"""Vercel serverless entrypoint: serves the FastAPI backend under /api/*.

Vercel's filesystem is read-only except /tmp, so the archive lives in /tmp and is
re-seeded with the founding lore whenever a fresh instance starts. Stories sealed by
visitors persist while the instance stays warm. For permanent data, host the backend
on a server with a disk (see DEPLOY.md).
"""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))
os.environ.setdefault("DATA_DIR", "/tmp/obsidian-archive")
os.environ.setdefault("CORS_ORIGINS", "")

from app.config import load_settings  # noqa: E402
from app.main import create_app  # noqa: E402
from app.seed import seed_if_empty  # noqa: E402

settings = load_settings()
app = create_app(settings)
seed_if_empty(app, settings)
