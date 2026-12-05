"""SQLite archive database: the searchable index of sealed stories, plus the simulated chain state."""
from __future__ import annotations

import sqlite3
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS stories (
    id                   TEXT PRIMARY KEY,
    pda_address          TEXT NOT NULL UNIQUE,
    title                TEXT NOT NULL,
    body                 TEXT NOT NULL,
    word_count           INTEGER NOT NULL,
    author_wallet        TEXT NOT NULL,
    current_holder       TEXT NOT NULL,
    variant_id           TEXT NOT NULL,
    gem_mint_address     TEXT NOT NULL,
    storage_uri          TEXT NOT NULL,
    sha256_hash          TEXT NOT NULL,
    status               TEXT NOT NULL DEFAULT 'Active',
    sealed_at            TEXT NOT NULL,
    burned_at            TEXT,
    seal_tx              TEXT NOT NULL,
    burn_tx              TEXT,
    roll_value           INTEGER NOT NULL,
    roll_entropy         TEXT NOT NULL,
    roll_signature       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_stories_status  ON stories(status, sealed_at);
CREATE INDEX IF NOT EXISTS idx_stories_holder  ON stories(current_holder);
CREATE UNIQUE INDEX IF NOT EXISTS idx_stories_sha_active
    ON stories(sha256_hash) WHERE status = 'Active';

-- Simulated Token-2022 balances (one row per wallet x Gem/Ore variant)
CREATE TABLE IF NOT EXISTS balances (
    wallet      TEXT NOT NULL,
    variant_id  TEXT NOT NULL,
    amount      INTEGER NOT NULL DEFAULT 0 CHECK (amount >= 0),
    PRIMARY KEY (wallet, variant_id)
);

-- Single-use nonces for wallet signatures
CREATE TABLE IF NOT EXISTS nonces (
    nonce       TEXT PRIMARY KEY,
    wallet      TEXT NOT NULL,
    expires_at  INTEGER NOT NULL
);
"""


def connect(db_path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


def init_db(db_path: Path) -> None:
    conn = connect(db_path)
    try:
        conn.executescript(SCHEMA)
        conn.commit()
    finally:
        conn.close()
