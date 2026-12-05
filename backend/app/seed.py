"""Seed the Archive with founding TGF lore, sealed through the real API flow.

Run from backend/:  python -m app.seed
"""
from __future__ import annotations

import hashlib

import base58
from fastapi.testclient import TestClient
from nacl.signing import SigningKey

from . import auth
from .config import load_settings
from .main import create_app, story_hash

LORE = [
    ("The First Seam",
     "Before the Forge had a name, there was only the seam: a black vein running through the mountain like a "
     "sentence no one had finished. The first smiths did not mine it. They listened to it. They pressed their "
     "palms against the cold rock and felt something warm moving underneath, slow as breath. When at last they "
     "struck it, the ore did not crumble. It rang. Every hammer since has been an attempt to strike that note again."),
    ("Ashwalker's Ledger",
     "The Ashwalker kept no gold, only a ledger. In it she wrote the name of every story told beside her fire, "
     "and beside each name a stone: copper for a tale told once, quartz for a tale told twice, obsidian for a "
     "tale that no one could forget. When she died the villagers opened the ledger expecting a fortune. They found "
     "the stones instead, each one warm, each one humming the story it had been paid for."),
    ("On the Keeping of Relics",
     "A relic is not kept by locking it away. A relic is kept by being held. The Archive does not own what is "
     "sealed within it; it only guards the door. Whoever holds the stone holds the story, and whoever holds the "
     "story may, if they choose, return it to the fire. This is the oldest law of the Forge: nothing preserved "
     "against the will of its keeper is preserved at all. It is merely imprisoned."),
    ("Evolcarite",
     "They say Evolcarite has never been seen the same way twice. A smith who found a shard of it described it as "
     "violet; her apprentice, looking a moment later, swore it was the grey of rain. They argued until dawn and "
     "then noticed the stone had changed again, this time to the exact colour of the argument. No one has ever "
     "mined it on purpose. It surfaces only when someone tells a story that has never been told before."),
]


def seed_if_empty(app, settings) -> None:
    """Seal the founding lore when the archive has no stories (used by the hosted demo on cold start)."""
    import sqlite3
    conn = sqlite3.connect(settings.db_path)
    try:
        empty = conn.execute("SELECT COUNT(*) FROM stories").fetchone()[0] == 0
    finally:
        conn.close()
    if empty:
        seed(app, settings, verbose=False)


def main() -> None:
    settings = load_settings()
    seed(create_app(settings), settings)


def seed(app, settings, verbose: bool = True) -> None:
    client = TestClient(app)
    token = client.post("/api/access", json={"key": settings.access_key}).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    signer = SigningKey(hashlib.sha256(b"tgf-lore-keeper").digest())
    wallet = base58.b58encode(bytes(signer.verify_key)).decode()

    for title, body in LORE:
        nonce = client.get("/api/nonce", params={"wallet": wallet}, headers=headers).json()["nonce"]
        msg = auth.seal_message(wallet, story_hash(title, body), nonce)
        sig = base58.b58encode(signer.sign(msg.encode()).signature).decode()
        resp = client.post("/api/stories", headers=headers, json={
            "wallet": wallet, "title": title, "body": body, "nonce": nonce, "signature": sig,
        })
        if not verbose:
            continue
        if resp.status_code == 201:
            print(f"sealed  {title!r:32} -> {resp.json()['gem']['name']}")
        elif resp.status_code == 409:
            print(f"exists  {title!r}")
        else:
            print(f"failed  {title!r}: {resp.status_code} {resp.text}")


if __name__ == "__main__":
    main()
