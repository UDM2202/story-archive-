# The Obsidian Archive — v1.0

A literary vault for The Genesis Forge. Writers connect a Solana wallet, compose inside **The Forge**,
seal their story to permanent storage, and receive a randomly rolled **Gem/Ore token** bound to it.
Everyone with the access key can browse and read the Archive; holders manage their relics in **My Vault**.

> Standalone product. Shares no database, wallet session, logic or branding with Nox Games / Nox Bingo.

```
backend/    Python 3.11+ · FastAPI · SQLite · PyNaCl (Ed25519)
frontend/   React 18 · Vite · react-router · Web Audio API · Canvas
```

## Run it locally

```bash
# 1. API (http://127.0.0.1:8000)
cd backend
python -m venv .venv
.venv\Scripts\activate            # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env              # optional, defaults work
python -m app.seed                # optional: seals 4 founding lore stories
uvicorn app.main:app --reload --port 8000

# 2. Web app (http://localhost:5173)
cd frontend
npm install
cp .env.example .env              # enables the dev burner wallet
npm run dev
```

The default access key is **`obsidian`**. Change it with `ACCESS_KEY` in `backend/.env`.

Tests: `cd backend && python -m pytest`

### Testing on a phone
`npm run dev` listens on your LAN. On mobile, open the URL inside Phantom's or Solflare's in-app
browser, or in Brave. When no wallet is detected on mobile, the Connect menu offers "Open in Phantom/Solflare"
deep links. The dev burner wallet (`VITE_DEV_WALLET=true`) lets you test on desktop without an extension.
**Turn it off in production.**

## What's built

| Brief requirement | Where |
|---|---|
| Access-key gate ("This vault is sealed to uninvited eyes") | `frontend/src/pages/Gate.jsx`, `POST /api/access` |
| Wallet connect, no accounts (Phantom, Solflare, Brave) | `frontend/src/lib/wallet.jsx` (signMessage, nonce-protected) |
| Forge: **Idle** dormant embers / **Ignition** fire + crackle loop / **Enraged** red embers + roar + text lock | `pages/Forge.jsx`, `components/EmberCanvas.jsx`, `lib/audio.jsx` |
| Mute toggle (accessible, remembered) | header and Forge chamber |
| Seal → anvil strike → storage upload → mint → reveal | `POST /api/stories`, `components/SealReveal.jsx` |
| 12 Gem/Ore variants, 3 tiers, random roll, Evolcarite ultra-rare | `backend/app/tokens.py` |
| Story Record PDA fields (`story_id`, `current_holder_wallet`, `gem_mint_address`, `storage_uri`, `sha256_hash`, `status`) | `stories` table, shown under "On-chain Story Record" in the reader |
| Holder-only `burn_story` (holder match **and** balance ≥ 1), removes story from public Archive | `backend/app/chain.py`, `POST /api/stories/{id}/burn` |
| Public Archive: search, tier/variant filters, sort, reader | `pages/Archive.jsx`, `pages/Reader.jsx` |
| Personal Vault: balances of all 12 tokens + bound stories | `pages/Vault.jsx`, `GET /api/vault/{wallet}` |
| Mobile-first down to 375px | `styles.css` |

All sounds are generated with the Web Audio API, so there are no audio files to license or ship.

### Roll odds (out of 10,000)
Tier 1: 70% (17.5% each) · Tier 2: 25% (6.25% each) · Tier 3: 5%: Geodrill 1.6%, Genesis Core 1.6%,
Sovereign Obsidian 1.55%, **Evolcarite 0.25%**. Edit `CATALOG` in `tokens.py` to tune.

## Developer confirmation checklist: proposed answers

1. **Randomness:** a backend-signed roll (`tokens.py`). The author signs the story hash first.
   Entropy is then `HMAC(secret, story_id|wallet|sha256)`, and the result is signed with an Ed25519 key.
   `SHA-256(secret)` is published at `/api/config` as a commitment. The on-chain program would verify the
   Ed25519 signature (ed25519 sysvar) before minting. Switchboard/ORAO VRF is the upgrade path if the
   client wants fully trustless rolls, at roughly 0.002 SOL extra per seal.
2. **Non-sellable transfers:** a Token-2022 Transfer Hook program that rejects transfers whose
   destination owner is a known DEX/AMM/marketplace program or a PDA, while allowing wallet-to-wallet
   transfers. It should be paired with an allowlist-update authority, and no liquidity pools should be created.
3. **Storage:** `local` (dev) and `pinata` (IPFS) providers are implemented (`storage.py`).
   Irys/Arweave is the recommended production choice for true permanence. Its SDK is Node-only,
   so it would run as a small upload sidecar behind the same `put()` interface.

## What is simulated in this build

The **chain layer is simulated** (`SimulatedChain` in `backend/app/chain.py`). Mints, balances, Story Record
PDAs, transactions and burns are modeled faithfully in SQLite, but nothing is written to Solana yet.
Mint addresses, PDAs and tx signatures are deterministic or random placeholders. Going live on devnet
requires:

- an Anchor program (Rust) with `seal_story` / `burn_story` and the Story Record PDA
- the Token-2022 transfer-hook program and 12 mints (`decimals = 0`)
- a `SolanaChain` class implementing `mint_to / balance / burn_story`, with burns signed by the holder's
  wallet as a real transaction (today the burn is authorized by a signed message)

Token transfers between wallets aren't modeled in the simulation, so `current_holder` is always the author.

## API

All routes except `/api/access` and `/api/health` require `Authorization: Bearer <token>`.

| Method | Path | |
|---|---|---|
| POST | `/api/access` | `{key}` → access token |
| GET | `/api/config` | word cap, catalog, roll signer + commitment |
| GET | `/api/nonce?wallet=` | single-use nonce (5 min) |
| POST | `/api/stories` | seal `{wallet,title,body,nonce,signature}` |
| GET | `/api/stories?q=&tier=&variant=&sort=&limit=&offset=` | Active stories |
| GET | `/api/stories/{id}` | full story, record and roll proof |
| POST | `/api/stories/{id}/burn` | `{wallet,nonce,signature}` |
| GET | `/api/vault/{wallet}` | balances + bound stories |
