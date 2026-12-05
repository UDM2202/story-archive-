import base58
import pytest
from fastapi.testclient import TestClient
from nacl.signing import SigningKey

from app import auth
from app.config import load_settings
from app.main import create_app, story_hash
from app.tokens import CATALOG, ROLL_SPACE, Roller, variant_for_roll, verify_roll

BODY = " ".join(["The ember remembered every word spoken over the anvil."] * 5)


@pytest.fixture()
def env(tmp_path, monkeypatch):
    monkeypatch.setenv("ACCESS_KEY", "test-key")
    monkeypatch.setenv("WORD_CAP", "100")
    monkeypatch.setenv("MIN_WORDS", "10")
    client = TestClient(create_app(load_settings(tmp_path)))
    token = client.post("/api/access", json={"key": "test-key"}).json()["token"]
    client.headers["Authorization"] = f"Bearer {token}"
    return client


def make_wallet():
    key = SigningKey.generate()
    return key, base58.b58encode(bytes(key.verify_key)).decode()


def sign(key, message):
    return base58.b58encode(key.sign(message.encode()).signature).decode()


def seal(client, key, wallet, title="Ember", body=BODY):
    nonce = client.get("/api/nonce", params={"wallet": wallet}).json()["nonce"]
    sig = sign(key, auth.seal_message(wallet, story_hash(title, body), nonce))
    return client.post("/api/stories", json={"wallet": wallet, "title": title, "body": body,
                                              "nonce": nonce, "signature": sig})


def burn(client, key, wallet, story_id):
    nonce = client.get("/api/nonce", params={"wallet": wallet}).json()["nonce"]
    sig = sign(key, auth.burn_message(wallet, story_id, nonce))
    return client.post(f"/api/stories/{story_id}/burn", json={"wallet": wallet, "nonce": nonce, "signature": sig})


def test_gate_rejects_wrong_key_and_missing_token(env):
    assert env.post("/api/access", json={"key": "nope"}).status_code == 403
    assert env.get("/api/config", headers={"Authorization": ""}).status_code == 401


def test_catalog_shape():
    assert len(CATALOG) == 12
    assert {v["tier"] for v in CATALOG} == {1, 2, 3}
    assert all(sum(1 for v in CATALOG if v["tier"] == t) == 4 for t in (1, 2, 3))
    assert variant_for_roll(ROLL_SPACE - 1)["id"] == "evolcarite"


def test_roll_is_signed_and_verifiable():
    roller = Roller(b"s" * 32, b"k" * 32)
    r = roller.roll("abc", "wallet", "hash")
    assert verify_roll(roller.signer_public_key, "abc", "wallet", "hash", r["roll"], r["variant"]["id"], r["signature"])
    assert not verify_roll(roller.signer_public_key, "abc", "wallet", "other", r["roll"], r["variant"]["id"], r["signature"])


def test_seal_mints_and_lists(env):
    key, wallet = make_wallet()
    resp = seal(env, key, wallet)
    assert resp.status_code == 201, resp.text
    story = resp.json()
    assert story["record"]["status"] == "Active"
    assert story["record"]["current_holder_wallet"] == wallet
    assert story["roll"]["verified"] is True

    listing = env.get("/api/stories").json()
    assert listing["total"] == 1
    vault = env.get(f"/api/vault/{wallet}").json()
    gem = next(b for b in vault["balances"] if b["id"] == story["gem"]["id"])
    assert gem["amount"] == 1


def test_seal_rejects_bad_signature_replay_and_duplicates(env):
    key, wallet = make_wallet()
    nonce = env.get("/api/nonce", params={"wallet": wallet}).json()["nonce"]
    good = sign(key, auth.seal_message(wallet, story_hash("Ember", BODY), nonce))
    tampered = {"wallet": wallet, "title": "Ember", "body": BODY + " extra", "nonce": nonce, "signature": good}
    assert env.post("/api/stories", json=tampered).status_code == 401

    ok = {"wallet": wallet, "title": "Ember", "body": BODY, "nonce": nonce, "signature": good}
    assert env.post("/api/stories", json=ok).status_code == 201
    assert env.post("/api/stories", json=ok).status_code == 401  # nonce reused
    assert seal(env, key, wallet).status_code == 409             # identical story


def test_word_limits(env):
    key, wallet = make_wallet()
    assert seal(env, key, wallet, body="too short").status_code == 400
    assert seal(env, key, wallet, body=" ".join(["word"] * 101)).status_code == 400


def test_only_holder_can_burn(env):
    key, wallet = make_wallet()
    story = seal(env, key, wallet).json()
    other_key, other = make_wallet()
    assert burn(env, other_key, other, story["id"]).status_code == 403

    resp = burn(env, key, wallet, story["id"])
    assert resp.status_code == 200
    assert resp.json()["record"]["status"] == "Burned"
    assert env.get("/api/stories").json()["total"] == 0
    assert env.get(f"/api/stories/{story['id']}").status_code == 410
    assert burn(env, key, wallet, story["id"]).status_code == 403
    vault = env.get(f"/api/vault/{wallet}").json()
    assert all(b["amount"] == 0 for b in vault["balances"])


def test_search_and_filters(env):
    key, wallet = make_wallet()
    a = seal(env, key, wallet, title="Copper Dawn").json()
    seal(env, key, wallet, title="Glass Night")
    assert env.get("/api/stories", params={"q": "copper"}).json()["total"] == 1
    tier = a["gem"]["tier"]
    assert env.get("/api/stories", params={"tier": tier}).json()["total"] >= 1
    assert env.get("/api/stories", params={"q": "100%_"}).json()["total"] == 0
