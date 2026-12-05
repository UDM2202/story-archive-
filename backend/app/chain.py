"""Chain layer.

`SimulatedChain` mirrors the on-chain model from the brief inside SQLite so the
whole product runs end to end without a deployed program:

* 12 fungible Token-2022 mints (decimals = 0), one per Gem/Ore variant
* Story Record PDA: story_id, current_holder_wallet, gem_mint_address,
  storage_uri, sha256_hash, status (Active | Burned)
* burn_story: only the current holder, with balance >= 1 of the bound mint,
  can burn. Burning destroys 1 unit and marks the record Burned.

A `SolanaChain` implementation (Anchor program + Token-2022 transfer hook on
devnet) replaces this class behind the same three methods.
"""
from __future__ import annotations

import hashlib
import secrets
import sqlite3

import base58


class ChainError(RuntimeError):
    pass


def story_pda(story_id: str) -> str:
    """Deterministic stand-in for PDA(seeds=["story", story_id], program_id)."""
    return base58.b58encode(hashlib.sha256(f"obsidian-archive:story:{story_id}".encode()).digest()).decode()


def _fake_tx() -> str:
    return base58.b58encode(secrets.token_bytes(64)).decode()


class SimulatedChain:
    name = "simulated"

    def mint_to(self, conn: sqlite3.Connection, wallet: str, variant_id: str) -> str:
        conn.execute(
            """INSERT INTO balances (wallet, variant_id, amount) VALUES (?, ?, 1)
               ON CONFLICT(wallet, variant_id) DO UPDATE SET amount = amount + 1""",
            (wallet, variant_id),
        )
        return _fake_tx()

    def balance(self, conn: sqlite3.Connection, wallet: str, variant_id: str) -> int:
        row = conn.execute(
            "SELECT amount FROM balances WHERE wallet = ? AND variant_id = ?", (wallet, variant_id)
        ).fetchone()
        return row["amount"] if row else 0

    def burn_story(self, conn: sqlite3.Connection, story: sqlite3.Row, signer: str) -> str:
        if story["status"] != "Active":
            raise ChainError("This relic has already been burned.")
        if story["current_holder"] != signer:
            raise ChainError("Only the current holder of the bound token can burn this story.")
        if self.balance(conn, signer, story["variant_id"]) < 1:
            raise ChainError("Holder no longer has a balance of the bound Gem/Ore token.")
        conn.execute(
            "UPDATE balances SET amount = amount - 1 WHERE wallet = ? AND variant_id = ?",
            (signer, story["variant_id"]),
        )
        return _fake_tx()
