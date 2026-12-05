import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import bs58 from 'bs58'
import nacl from 'tweetnacl'

/*
 * Zero-account wallet connection: Phantom, Solflare and Brave's built-in wallet
 * inject providers into the page (desktop extensions and their mobile in-app
 * browsers). We only need connect() and signMessage(); no usernames, no passwords.
 */

const DEV_ENABLED = import.meta.env.VITE_DEV_WALLET === 'true'
const KIND_KEY = 'oa.wallet.kind'
const DEV_KEY = 'oa.wallet.dev'

function detect() {
  const w = window
  const list = []
  const phantom = w.phantom?.solana ?? (w.solana?.isPhantom ? w.solana : null)
  if (phantom) list.push({ kind: 'phantom', label: 'Phantom', provider: phantom })
  if (w.solflare?.isSolflare) list.push({ kind: 'solflare', label: 'Solflare', provider: w.solflare })
  if (w.braveSolana) list.push({ kind: 'brave', label: 'Brave Wallet', provider: w.braveSolana })
  else if (w.solana?.isBraveWallet) list.push({ kind: 'brave', label: 'Brave Wallet', provider: w.solana })
  if (!list.length && w.solana) list.push({ kind: 'injected', label: 'Solana Wallet', provider: w.solana })
  return list
}

function devBurner() {
  let secret = localStorage.getItem(DEV_KEY)
  let pair
  if (secret) pair = nacl.sign.keyPair.fromSecretKey(bs58.decode(secret))
  else {
    pair = nacl.sign.keyPair()
    localStorage.setItem(DEV_KEY, bs58.encode(pair.secretKey))
  }
  return {
    publicKey: bs58.encode(pair.publicKey),
    sign: async (bytes) => nacl.sign.detached(bytes, pair.secretKey),
  }
}

// Deep links that reopen this page inside a wallet's in-app browser (mobile).
export function mobileDeepLinks() {
  const url = encodeURIComponent(window.location.href)
  const ref = encodeURIComponent(window.location.origin)
  return [
    { label: 'Open in Phantom', href: `https://phantom.app/ul/browse/${url}?ref=${ref}` },
    { label: 'Open in Solflare', href: `https://solflare.com/ul/v1/browse/${url}?ref=${ref}` },
  ]
}

const WalletCtx = createContext(null)

export function WalletProvider({ children }) {
  const [available, setAvailable] = useState([])
  const [session, setSession] = useState(null) // { kind, label, address, sign }
  const [connecting, setConnecting] = useState(false)
  const [error, setError] = useState('')

  const options = useMemo(() => {
    const opts = [...available]
    if (DEV_ENABLED) opts.push({ kind: 'dev', label: 'Dev burner wallet' })
    return opts
  }, [available])

  const connect = useCallback(
    async (kind, { silent = false } = {}) => {
      setError('')
      setConnecting(true)
      try {
        if (kind === 'dev') {
          const dev = devBurner()
          setSession({ kind, label: 'Dev burner', address: dev.publicKey, sign: dev.sign })
        } else {
          const opt = detect().find((o) => o.kind === kind)
          if (!opt) throw new Error('Wallet not found in this browser.')
          const p = opt.provider
          const res = await p.connect(silent ? { onlyIfTrusted: true } : undefined)
          const pk = res?.publicKey ?? p.publicKey
          if (!pk) throw new Error('Wallet did not share an address.')
          setSession({
            kind,
            label: opt.label,
            address: pk.toString(),
            sign: async (bytes) => {
              const out = await p.signMessage(bytes, 'utf8')
              return out?.signature ?? out
            },
          })
        }
        localStorage.setItem(KIND_KEY, kind)
      } catch (e) {
        if (!silent) setError(e?.message || 'Connection was declined.')
      } finally {
        setConnecting(false)
      }
    },
    [],
  )

  const disconnect = useCallback(async () => {
    const opt = detect().find((o) => o.kind === session?.kind)
    try {
      await opt?.provider?.disconnect?.()
    } catch {
      /* ignore */
    }
    localStorage.removeItem(KIND_KEY)
    setSession(null)
  }, [session])

  const signMessage = useCallback(
    async (message) => {
      if (!session) throw new Error('Connect a wallet first.')
      const sig = await session.sign(new TextEncoder().encode(message))
      return bs58.encode(sig instanceof Uint8Array ? sig : new Uint8Array(sig))
    },
    [session],
  )

  // Providers inject asynchronously; poll briefly, then try a silent reconnect.
  useEffect(() => {
    let tries = 0
    const timer = setInterval(() => {
      const found = detect()
      setAvailable(found)
      tries += 1
      if (found.length || tries > 10) clearInterval(timer)
    }, 300)
    setAvailable(detect())
    const last = localStorage.getItem(KIND_KEY)
    if (last === 'dev' && DEV_ENABLED) connect('dev', { silent: true })
    else if (last) setTimeout(() => connect(last, { silent: true }), 400)
    return () => clearInterval(timer)
  }, [connect])

  // Follow account switches inside the wallet.
  useEffect(() => {
    const opt = detect().find((o) => o.kind === session?.kind)
    const p = opt?.provider
    if (!p?.on) return
    const onChange = (pk) => {
      if (pk) setSession((s) => (s ? { ...s, address: pk.toString() } : s))
      else setSession(null)
    }
    const onDisconnect = () => setSession(null)
    p.on('accountChanged', onChange)
    p.on('disconnect', onDisconnect)
    return () => {
      p.off?.('accountChanged', onChange)
      p.off?.('disconnect', onDisconnect)
    }
  }, [session?.kind])

  const value = {
    address: session?.address ?? null,
    label: session?.label ?? null,
    options,
    connecting,
    error,
    connect,
    disconnect,
    signMessage,
  }
  return <WalletCtx.Provider value={value}>{children}</WalletCtx.Provider>
}

export const useWallet = () => useContext(WalletCtx)
