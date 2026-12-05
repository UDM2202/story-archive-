"""Runtime settings, loaded from environment variables (and an optional backend/.env file)."""
from __future__ import annotations

import json
import os
import secrets
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv(path: Path) -> None:
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def _persistent_keys(data_dir: Path) -> dict:
    """Secrets generated once and kept in data/keys.json so restarts don't invalidate anything."""
    path = data_dir / "keys.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    keys = {
        "secret_key": secrets.token_hex(32),
        # Ed25519 seed for the roll signer (backend-signed roll, see tokens.py)
        "roll_signer_seed": secrets.token_hex(32),
        # Secret mixed into each roll's entropy. Its SHA-256 is published as a commitment.
        "roll_secret": secrets.token_hex(32),
    }
    path.write_text(json.dumps(keys, indent=2), encoding="utf-8")
    return keys


@dataclass
class Settings:
    data_dir: Path
    db_path: Path
    access_key: str
    secret_key: str
    roll_signer_seed: bytes
    roll_secret: bytes
    word_cap: int
    min_words: int
    title_max: int
    storage_provider: str
    pinata_jwt: str
    ipfs_gateway: str
    cors_origins: list[str] = field(default_factory=list)
    access_ttl_hours: int = 168


def load_settings(data_dir: Path | None = None) -> Settings:
    _load_dotenv(BASE_DIR / ".env")
    data_dir = Path(data_dir or os.environ.get("DATA_DIR") or BASE_DIR / "data")
    data_dir.mkdir(parents=True, exist_ok=True)
    keys = _persistent_keys(data_dir)
    return Settings(
        data_dir=data_dir,
        db_path=data_dir / "archive.db",
        access_key=os.environ.get("ACCESS_KEY", "obsidian"),
        secret_key=os.environ.get("SECRET_KEY") or keys["secret_key"],
        # Env overrides keep keys stable on hosts with throwaway disks (e.g. serverless).
        roll_signer_seed=bytes.fromhex(os.environ.get("ROLL_SIGNER_SEED") or keys["roll_signer_seed"]),
        roll_secret=bytes.fromhex(os.environ.get("ROLL_SECRET") or keys["roll_secret"]),
        word_cap=int(os.environ.get("WORD_CAP", 1500)),
        min_words=int(os.environ.get("MIN_WORDS", 25)),
        title_max=int(os.environ.get("TITLE_MAX", 120)),
        storage_provider=os.environ.get("STORAGE_PROVIDER", "local").lower(),
        pinata_jwt=os.environ.get("PINATA_JWT", ""),
        ipfs_gateway=os.environ.get("IPFS_GATEWAY", "https://gateway.pinata.cloud/ipfs/"),
        cors_origins=[
            o.strip()
            for o in os.environ.get(
                "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
            ).split(",")
            if o.strip()
        ],
        access_ttl_hours=int(os.environ.get("ACCESS_TTL_HOURS", 168)),
    )
