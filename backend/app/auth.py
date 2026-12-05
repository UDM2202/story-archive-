"""Access-key gate tokens and Solana wallet signature verification (no accounts, no passwords)."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import sqlite3
import time

import base58
from nacl.exceptions import BadSignatureError
from nacl.signing import VerifyKey

NONCE_TTL_SECONDS = 300


# ---------- access-key gate ----------

def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _unb64(data: str) -> bytes:
    return base64.urlsafe_b64decode(data + "=" * (-len(data) % 4))


def access_key_matches(given: str, expected: str) -> bool:
    return hmac.compare_digest(given.strip().encode(), expected.encode())


def issue_access_token(secret_key: str, ttl_hours: int) -> tuple[str, int]:
    exp = int(time.time()) + ttl_hours * 3600
    payload = _b64(json.dumps({"scope": "archive", "exp": exp}).encode())
    sig = _b64(hmac.new(secret_key.encode(), payload.encode(), hashlib.sha256).digest())
    return f"{payload}.{sig}", exp


def verify_access_token(secret_key: str, token: str) -> bool:
    try:
        payload, sig = token.split(".", 1)
        expected = _b64(hmac.new(secret_key.encode(), payload.encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expected):
            return False
        data = json.loads(_unb64(payload))
        return data.get("scope") == "archive" and data.get("exp", 0) > time.time()
    except Exception:
        return False


# ---------- wallets ----------

def is_valid_wallet(address: str) -> bool:
    try:
        return len(base58.b58decode(address)) == 32
    except Exception:
        return False


def issue_nonce(conn: sqlite3.Connection, wallet: str) -> str:
    nonce = secrets.token_hex(16)
    now = int(time.time())
    conn.execute("DELETE FROM nonces WHERE expires_at < ?", (now,))
    conn.execute(
        "INSERT INTO nonces (nonce, wallet, expires_at) VALUES (?, ?, ?)",
        (nonce, wallet, now + NONCE_TTL_SECONDS),
    )
    conn.commit()
    return nonce


def consume_nonce(conn: sqlite3.Connection, wallet: str, nonce: str) -> bool:
    cur = conn.execute(
        "DELETE FROM nonces WHERE nonce = ? AND wallet = ? AND expires_at >= ?",
        (nonce, wallet, int(time.time())),
    )
    conn.commit()
    return cur.rowcount == 1


def seal_message(wallet: str, sha256_hash: str, nonce: str) -> str:
    """Must match frontend/src/lib/messages.js exactly."""
    return (
        "Obsidian Archive - Seal Story\n"
        f"Wallet: {wallet}\n"
        f"Story SHA-256: {sha256_hash}\n"
        f"Nonce: {nonce}"
    )


def burn_message(wallet: str, story_id: str, nonce: str) -> str:
    """Must match frontend/src/lib/messages.js exactly."""
    return (
        "Obsidian Archive - Burn Story\n"
        f"Wallet: {wallet}\n"
        f"Story ID: {story_id}\n"
        f"Nonce: {nonce}"
    )


def verify_wallet_signature(wallet: str, message: str, signature_b58: str) -> bool:
    try:
        VerifyKey(base58.b58decode(wallet)).verify(message.encode("utf-8"), base58.b58decode(signature_b58))
        return True
    except (BadSignatureError, ValueError, TypeError):
        return False
