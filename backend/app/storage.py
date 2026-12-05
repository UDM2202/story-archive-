"""Permanent storage pipeline (developer checklist item 3).

`local`  - writes the sealed document to data/blobs/<sha256>.json. Dev/devnet prototyping only.
`pinata` - pins the document to IPFS through Pinata. Returns ipfs://<CID>.

An Irys/Arweave provider would implement the same two methods; Irys's uploader
SDK is Node-based, so it would run as a small sidecar the backend calls.
"""
from __future__ import annotations

import json
from pathlib import Path

import httpx


class StorageError(RuntimeError):
    pass


class LocalStorage:
    scheme = "local"

    def __init__(self, root: Path):
        self.root = root
        self.root.mkdir(parents=True, exist_ok=True)

    def put(self, document: dict) -> str:
        sha = document["sha256"]
        (self.root / f"{sha}.json").write_text(json.dumps(document, ensure_ascii=False, indent=2), encoding="utf-8")
        return f"local://{sha}"

    def gateway_url(self, uri: str) -> str | None:
        return None


class PinataStorage:
    scheme = "ipfs"
    endpoint = "https://api.pinata.cloud/pinning/pinJSONToIPFS"

    def __init__(self, jwt: str, gateway: str):
        if not jwt:
            raise StorageError("PINATA_JWT is required when STORAGE_PROVIDER=pinata")
        self.jwt = jwt
        self.gateway = gateway.rstrip("/") + "/"

    def put(self, document: dict) -> str:
        try:
            resp = httpx.post(
                self.endpoint,
                headers={"Authorization": f"Bearer {self.jwt}"},
                json={
                    "pinataContent": document,
                    "pinataMetadata": {"name": f"obsidian-archive-{document['sha256'][:16]}"},
                },
                timeout=30,
            )
            resp.raise_for_status()
        except httpx.HTTPError as exc:
            raise StorageError(f"IPFS pinning failed: {exc}") from exc
        return f"ipfs://{resp.json()['IpfsHash']}"

    def gateway_url(self, uri: str) -> str | None:
        return self.gateway + uri.removeprefix("ipfs://") if uri.startswith("ipfs://") else None


def make_storage(provider: str, data_dir: Path, pinata_jwt: str, gateway: str):
    if provider == "pinata":
        return PinataStorage(pinata_jwt, gateway)
    if provider == "local":
        return LocalStorage(data_dir / "blobs")
    raise StorageError(f"Unknown STORAGE_PROVIDER: {provider}")
