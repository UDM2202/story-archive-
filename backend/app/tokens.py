"""Gem/Ore catalog (3 tiers x 4 variants) and the backend-signed, verifiable roll.

Roll mechanism (developer checklist item 1)
-------------------------------------------
entropy   = HMAC-SHA256(roll_secret, story_id | wallet | sha256_hash)
roll      = uint64(entropy[:8]) mod 10_000            -> a number in [0, 9999]
variant   = the bucket in CATALOG that `roll` falls into (weights sum to 10_000)
signature = Ed25519(roll_signer, "OBSIDIAN-ROLL|v1|story_id|wallet|sha256|roll|variant")

* The wallet's signature over the story hash is taken *before* the roll, so the
  author cannot grind content against a known outcome.
* SHA-256(roll_secret) is published at /api/config as a commitment; rotating the
  secret and revealing the old one lets anyone recompute every past roll.
* The Ed25519 signature is what an Anchor program would check (via the
  ed25519 instruction sysvar) before minting, so the on-chain mint can only
  follow a roll the backend actually signed.
"""
from __future__ import annotations

import hashlib
import hmac

import base58
from nacl.signing import SigningKey, VerifyKey

ROLL_SPACE = 10_000

TIERS = {
    1: {"name": "Common Ore", "rank": "Standard Roll"},
    2: {"name": "Refined Alloy & Crystal", "rank": "Uncommon Roll"},
    3: {"name": "Masterwork Relic", "rank": "Rare / Ultra-Rare Roll"},
}

# Weights are out of 10_000. Tier odds: T1 70%, T2 25%, T3 5% (Evolcarite 0.25%).
CATALOG = [
    # Tier 1 - Common Ore
    {"id": "raw-oren-nugget", "name": "Raw Oren Nugget", "tier": 1, "weight": 1750,
     "lore": "Pulled warm from the first seam. Every forge begins here."},
    {"id": "tarnished-oren-shard", "name": "Tarnished Oren Shard", "tier": 1, "weight": 1750,
     "lore": "Dulled by age, still humming with the vein it came from."},
    {"id": "slagstone-pebble", "name": "Slagstone Pebble", "tier": 1, "weight": 1750,
     "lore": "What the fire leaves behind remembers the fire."},
    {"id": "ashen-copper-ore", "name": "Ashen Copper Ore", "tier": 1, "weight": 1750,
     "lore": "Grey-skinned copper, green at the heart."},
    # Tier 2 - Refined Alloy & Crystal
    {"id": "smelted-oren-ingot", "name": "Smelted Oren Ingot", "tier": 2, "weight": 625,
     "lore": "Ore that has passed through the flame and kept its shape."},
    {"id": "obsidian-shard", "name": "Obsidian Shard", "tier": 2, "weight": 625,
     "lore": "Volcanic glass, edge keener than any blade."},
    {"id": "oren-forged-sigil", "name": "Oren-Forged Sigil", "tier": 2, "weight": 625,
     "lore": "A mark struck at the anvil, owed to no one."},
    {"id": "deep-vein-quartz", "name": "Deep-Vein Quartz", "tier": 2, "weight": 625,
     "lore": "Grown in the dark for ten thousand years."},
    # Tier 3 - Masterwork Relic
    {"id": "geodrill", "name": "Geodrill", "tier": 3, "weight": 160,
     "lore": "The instrument that opened the Forge's first chamber."},
    {"id": "genesis-core", "name": "Genesis Core", "tier": 3, "weight": 160,
     "lore": "A fragment of the heat that started everything."},
    {"id": "sovereign-obsidian", "name": "Sovereign Obsidian", "tier": 3, "weight": 155,
     "lore": "Black glass that answers to no hand but its holder's."},
    {"id": "evolcarite", "name": "Evolcarite", "tier": 3, "weight": 25, "ultra_rare": True,
     "lore": "Ultra-rare. A mineral that changes each time it is observed."},
]

assert sum(v["weight"] for v in CATALOG) == ROLL_SPACE

VARIANTS = {v["id"]: v for v in CATALOG}


def mint_address(variant_id: str) -> str:
    """Deterministic placeholder mint address per variant (replaced by real Token-2022 mints on devnet)."""
    return base58.b58encode(hashlib.sha256(f"obsidian-archive:mint:{variant_id}".encode()).digest()).decode()


def public_catalog() -> list[dict]:
    out = []
    for v in CATALOG:
        out.append({
            **{k: v[k] for k in ("id", "name", "tier", "lore")},
            "ultra_rare": bool(v.get("ultra_rare")),
            "tier_name": TIERS[v["tier"]]["name"],
            "probability": v["weight"] / ROLL_SPACE,
            "mint_address": mint_address(v["id"]),
        })
    return out


def variant_for_roll(roll: int) -> dict:
    if not 0 <= roll < ROLL_SPACE:
        raise ValueError("roll out of range")
    acc = 0
    for v in CATALOG:
        acc += v["weight"]
        if roll < acc:
            return v
    raise AssertionError("unreachable")


def roll_message(story_id: str, wallet: str, sha256_hash: str, roll: int, variant_id: str) -> bytes:
    return f"OBSIDIAN-ROLL|v1|{story_id}|{wallet}|{sha256_hash}|{roll}|{variant_id}".encode()


class Roller:
    def __init__(self, roll_secret: bytes, signer_seed: bytes):
        self._secret = roll_secret
        self._signer = SigningKey(signer_seed)

    @property
    def signer_public_key(self) -> str:
        return base58.b58encode(bytes(self._signer.verify_key)).decode()

    @property
    def secret_commitment(self) -> str:
        return hashlib.sha256(self._secret).hexdigest()

    def roll(self, story_id: str, wallet: str, sha256_hash: str) -> dict:
        entropy = hmac.new(self._secret, f"{story_id}|{wallet}|{sha256_hash}".encode(), hashlib.sha256).digest()
        roll = int.from_bytes(entropy[:8], "big") % ROLL_SPACE
        variant = variant_for_roll(roll)
        sig = self._signer.sign(roll_message(story_id, wallet, sha256_hash, roll, variant["id"])).signature
        return {
            "roll": roll,
            "variant": variant,
            "entropy": entropy.hex(),
            "signature": base58.b58encode(sig).decode(),
        }


def verify_roll(signer_public_key: str, story_id: str, wallet: str, sha256_hash: str,
                roll: int, variant_id: str, signature: str) -> bool:
    try:
        VerifyKey(base58.b58decode(signer_public_key)).verify(
            roll_message(story_id, wallet, sha256_hash, roll, variant_id), base58.b58decode(signature)
        )
    except Exception:
        return False
    return variant_for_roll(roll)["id"] == variant_id
