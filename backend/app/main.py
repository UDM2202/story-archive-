"""Obsidian Archive API (FastAPI).

Run:  uvicorn app.main:app --reload --port 8000   (from the backend/ directory)
"""
from __future__ import annotations

import hashlib
import re
import secrets
import sqlite3
from datetime import datetime, timezone
from typing import Iterator, Literal, Optional

import base58
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import auth
from .chain import ChainError, SimulatedChain, story_pda
from .config import Settings, load_settings
from .db import connect, init_db
from .storage import StorageError, make_storage
from .tokens import TIERS, VARIANTS, Roller, mint_address, public_catalog, verify_roll

WORD_RE = re.compile(r"\S+")


def count_words(text: str) -> int:
    return len(WORD_RE.findall(text))


def story_hash(title: str, body: str) -> str:
    """Must match frontend/src/lib/hash.js: sha256(title + "\\n\\n" + body)."""
    return hashlib.sha256(f"{title}\n\n{body}".encode("utf-8")).hexdigest()


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


# ---------- request models ----------

class AccessIn(BaseModel):
    key: str = Field(..., max_length=256)


class SealIn(BaseModel):
    wallet: str
    title: str
    body: str
    nonce: str
    signature: str


class BurnIn(BaseModel):
    wallet: str
    nonce: str
    signature: str


# ---------- serialisation ----------

def variant_public(variant_id: str) -> dict:
    v = VARIANTS[variant_id]
    return {
        "id": v["id"],
        "name": v["name"],
        "tier": v["tier"],
        "tier_name": TIERS[v["tier"]]["name"],
        "ultra_rare": bool(v.get("ultra_rare")),
    }


def story_summary(row: sqlite3.Row) -> dict:
    body = row["body"]
    excerpt = body[:280].rsplit(" ", 1)[0] + "…" if len(body) > 280 else body
    return {
        "id": row["id"],
        "title": row["title"],
        "excerpt": excerpt,
        "word_count": row["word_count"],
        "author_wallet": row["author_wallet"],
        "current_holder": row["current_holder"],
        "gem": variant_public(row["variant_id"]),
        "status": row["status"],
        "sealed_at": row["sealed_at"],
    }


def story_full(row: sqlite3.Row, storage, roller: Roller) -> dict:
    return {
        **story_summary(row),
        "body": row["body"],
        "record": {
            "pda_address": row["pda_address"],
            "story_id": row["id"],
            "current_holder_wallet": row["current_holder"],
            "gem_mint_address": row["gem_mint_address"],
            "storage_uri": row["storage_uri"],
            "storage_url": storage.gateway_url(row["storage_uri"]),
            "sha256_hash": row["sha256_hash"],
            "status": row["status"],
            "seal_tx": row["seal_tx"],
            "burn_tx": row["burn_tx"],
            "burned_at": row["burned_at"],
        },
        "roll": {
            "value": row["roll_value"],
            "entropy": row["roll_entropy"],
            "signature": row["roll_signature"],
            "signer": roller.signer_public_key,
            "verified": verify_roll(
                roller.signer_public_key, row["id"], row["author_wallet"], row["sha256_hash"],
                row["roll_value"], row["variant_id"], row["roll_signature"],
            ),
        },
    }


# ---------- app factory ----------

def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings()
    init_db(settings.db_path)
    storage = make_storage(settings.storage_provider, settings.data_dir, settings.pinata_jwt, settings.ipfs_gateway)
    chain = SimulatedChain()
    roller = Roller(settings.roll_secret, settings.roll_signer_seed)

    app = FastAPI(title="Obsidian Archive API", version="1.0.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )

    def get_db() -> Iterator[sqlite3.Connection]:
        conn = connect(settings.db_path)
        try:
            yield conn
        finally:
            conn.close()

    def require_access(authorization: Optional[str] = Header(None)) -> None:
        token = (authorization or "").removeprefix("Bearer ").strip()
        if not token or not auth.verify_access_token(settings.secret_key, token):
            raise HTTPException(401, "The vault is sealed. Present your access key.")

    def require_wallet(wallet: str) -> str:
        if not auth.is_valid_wallet(wallet):
            raise HTTPException(400, "Invalid Solana wallet address.")
        return wallet

    # ----- gate -----

    @app.post("/api/access")
    def enter(payload: AccessIn):
        if not auth.access_key_matches(payload.key, settings.access_key):
            raise HTTPException(403, "That key does not open this vault.")
        token, exp = auth.issue_access_token(settings.secret_key, settings.access_ttl_hours)
        return {"token": token, "expires_at": exp}

    @app.get("/api/health")
    def health():
        return {"ok": True}

    protected = [Depends(require_access)]

    # ----- config -----

    @app.get("/api/config", dependencies=protected)
    def config():
        return {
            "word_cap": settings.word_cap,
            "min_words": settings.min_words,
            "title_max": settings.title_max,
            "tiers": [{"tier": t, **info} for t, info in TIERS.items()],
            "catalog": public_catalog(),
            "chain": chain.name,
            "storage": settings.storage_provider,
            "roll": {
                "signer": roller.signer_public_key,
                "secret_commitment": roller.secret_commitment,
                "scheme": "HMAC-SHA256(secret, story_id|wallet|sha256) -> u64 mod 10000, Ed25519-signed",
            },
        }

    # ----- wallet nonce -----

    @app.get("/api/nonce", dependencies=protected)
    def nonce(wallet: str = Query(...), conn: sqlite3.Connection = Depends(get_db)):
        require_wallet(wallet)
        return {"nonce": auth.issue_nonce(conn, wallet)}

    # ----- seal -----

    @app.post("/api/stories", dependencies=protected, status_code=201)
    def seal(payload: SealIn, conn: sqlite3.Connection = Depends(get_db)):
        wallet = require_wallet(payload.wallet)
        title, body = payload.title, payload.body
        if not title.strip() or title != title.strip():
            raise HTTPException(400, "A story needs a title (without leading or trailing spaces).")
        if len(title) > settings.title_max:
            raise HTTPException(400, f"Title must be at most {settings.title_max} characters.")
        if body != body.strip():
            raise HTTPException(400, "Story body must not have leading or trailing whitespace.")
        words = count_words(body)
        if words < settings.min_words:
            raise HTTPException(400, f"A sealed story needs at least {settings.min_words} words.")
        if words > settings.word_cap:
            raise HTTPException(400, f"The Forge accepts at most {settings.word_cap} words.")

        sha = story_hash(title, body)
        message = auth.seal_message(wallet, sha, payload.nonce)
        if not auth.verify_wallet_signature(wallet, message, payload.signature):
            raise HTTPException(401, "Wallet signature does not match this story.")
        if not auth.consume_nonce(conn, wallet, payload.nonce):
            raise HTTPException(401, "Signature request expired or already used. Try sealing again.")

        if conn.execute(
            "SELECT 1 FROM stories WHERE sha256_hash = ? AND status = 'Active'", (sha,)
        ).fetchone():
            raise HTTPException(409, "This exact story is already sealed in the Archive.")

        story_id = base58.b58encode(secrets.token_bytes(8)).decode()
        sealed_at = now_iso()
        try:
            storage_uri = storage.put({
                "app": "obsidian-archive",
                "version": 1,
                "story_id": story_id,
                "title": title,
                "body": body,
                "author_wallet": wallet,
                "sha256": sha,
                "sealed_at": sealed_at,
                "author_signature": payload.signature,
                "author_message": message,
            })
        except StorageError as exc:
            raise HTTPException(502, str(exc)) from exc

        rolled = roller.roll(story_id, wallet, sha)
        variant_id = rolled["variant"]["id"]
        try:
            tx = chain.mint_to(conn, wallet, variant_id)
            conn.execute(
                """INSERT INTO stories (id, pda_address, title, body, word_count, author_wallet,
                       current_holder, variant_id, gem_mint_address, storage_uri, sha256_hash,
                       status, sealed_at, seal_tx, roll_value, roll_entropy, roll_signature)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,'Active',?,?,?,?,?)""",
                (story_id, story_pda(story_id), title, body, words, wallet, wallet, variant_id,
                 mint_address(variant_id), storage_uri, sha, sealed_at, tx,
                 rolled["roll"], rolled["entropy"], rolled["signature"]),
            )
            conn.commit()
        except sqlite3.IntegrityError as exc:
            conn.rollback()
            raise HTTPException(409, "This exact story is already sealed in the Archive.") from exc

        row = conn.execute("SELECT * FROM stories WHERE id = ?", (story_id,)).fetchone()
        return story_full(row, storage, roller)

    # ----- browse / read -----

    @app.get("/api/stories", dependencies=protected)
    def list_stories(
        q: str = Query("", max_length=200),
        tier: Optional[int] = Query(None, ge=1, le=3),
        variant: Optional[str] = None,
        sort: Literal["newest", "oldest"] = "newest",
        limit: int = Query(12, ge=1, le=50),
        offset: int = Query(0, ge=0),
        conn: sqlite3.Connection = Depends(get_db),
    ):
        where, params = ["status = 'Active'"], []
        if q.strip():
            like = "%" + q.strip().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
            where.append("(title LIKE ? ESCAPE '\\' OR body LIKE ? ESCAPE '\\' OR author_wallet = ?)")
            params += [like, like, q.strip()]
        if tier:
            ids = [v["id"] for v in VARIANTS.values() if v["tier"] == tier]
            where.append(f"variant_id IN ({','.join('?' * len(ids))})")
            params += ids
        if variant:
            if variant not in VARIANTS:
                raise HTTPException(400, "Unknown Gem/Ore variant.")
            where.append("variant_id = ?")
            params.append(variant)
        clause = " AND ".join(where)
        order = "DESC" if sort == "newest" else "ASC"
        total = conn.execute(f"SELECT COUNT(*) FROM stories WHERE {clause}", params).fetchone()[0]
        rows = conn.execute(
            f"SELECT * FROM stories WHERE {clause} ORDER BY sealed_at {order}, rowid {order} LIMIT ? OFFSET ?",
            params + [limit, offset],
        ).fetchall()
        return {"total": total, "items": [story_summary(r) for r in rows]}

    @app.get("/api/stories/{story_id}", dependencies=protected)
    def read_story(story_id: str, viewer: Optional[str] = None, conn: sqlite3.Connection = Depends(get_db)):
        row = conn.execute("SELECT * FROM stories WHERE id = ?", (story_id,)).fetchone()
        if not row:
            raise HTTPException(404, "No story by that seal exists.")
        if row["status"] != "Active" and viewer != row["current_holder"]:
            raise HTTPException(410, "This relic was burned by its holder and has left the Archive.")
        return story_full(row, storage, roller)

    # ----- personal vault -----

    @app.get("/api/vault/{wallet}", dependencies=protected)
    def vault(wallet: str, conn: sqlite3.Connection = Depends(get_db)):
        require_wallet(wallet)
        balances = {
            r["variant_id"]: r["amount"]
            for r in conn.execute("SELECT variant_id, amount FROM balances WHERE wallet = ?", (wallet,))
        }
        rows = conn.execute(
            "SELECT * FROM stories WHERE current_holder = ? ORDER BY sealed_at DESC, rowid DESC", (wallet,)
        ).fetchall()
        return {
            "wallet": wallet,
            "balances": [{**g, "amount": balances.get(g["id"], 0)} for g in public_catalog()],
            "stories": [story_summary(r) for r in rows],
        }

    # ----- burn -----

    @app.post("/api/stories/{story_id}/burn", dependencies=protected)
    def burn(story_id: str, payload: BurnIn, conn: sqlite3.Connection = Depends(get_db)):
        wallet = require_wallet(payload.wallet)
        row = conn.execute("SELECT * FROM stories WHERE id = ?", (story_id,)).fetchone()
        if not row:
            raise HTTPException(404, "No story by that seal exists.")
        if not auth.verify_wallet_signature(wallet, auth.burn_message(wallet, story_id, payload.nonce), payload.signature):
            raise HTTPException(401, "Wallet signature is invalid for this burn.")
        if not auth.consume_nonce(conn, wallet, payload.nonce):
            raise HTTPException(401, "Signature request expired or already used.")
        try:
            tx = chain.burn_story(conn, row, wallet)
            conn.execute(
                "UPDATE stories SET status = 'Burned', burned_at = ?, burn_tx = ? WHERE id = ?",
                (now_iso(), tx, story_id),
            )
            conn.commit()
        except ChainError as exc:
            conn.rollback()
            raise HTTPException(403, str(exc)) from exc
        row = conn.execute("SELECT * FROM stories WHERE id = ?", (story_id,)).fetchone()
        return story_full(row, storage, roller)

    @app.exception_handler(sqlite3.Error)
    async def db_error(_: Request, exc: sqlite3.Error):
        from fastapi.responses import JSONResponse
        return JSONResponse({"detail": "The Archive could not complete that request."}, status_code=500)

    return app


app = create_app()
