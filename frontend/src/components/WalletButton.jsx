import { useEffect, useRef, useState } from 'react'
import { mobileDeepLinks, useWallet } from '../lib/wallet'
import { shortAddr } from '../lib/messages'

export default function WalletButton({ block = false }) {
  const { address, label, options, connect, disconnect, connecting, error } = useWallet()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  const realWallets = options.filter((o) => o.kind !== 'dev')

  return (
    <div className={`wallet ${block ? 'wallet--block' : ''}`} ref={ref}>
      <button
        type="button"
        className={`btn ${address ? 'btn--ghost' : 'btn--outline'} ${block ? 'btn--block' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        {connecting ? 'Connecting…' : address ? shortAddr(address) : 'Connect Wallet'}
      </button>
      {open && (
        <div className="wallet__menu" role="menu">
          {address ? (
            <>
              <div className="wallet__who">
                <span className="muted">{label}</span>
                <code>{shortAddr(address)}</code>
              </div>
              <button
                type="button"
                role="menuitem"
                className="wallet__item"
                onClick={() => navigator.clipboard?.writeText(address)}
              >
                Copy address
              </button>
              <button
                type="button"
                role="menuitem"
                className="wallet__item"
                onClick={() => {
                  disconnect()
                  setOpen(false)
                }}
              >
                Disconnect
              </button>
            </>
          ) : (
            <>
              {options.map((o) => (
                <button
                  key={o.kind}
                  type="button"
                  role="menuitem"
                  className="wallet__item"
                  onClick={async () => {
                    await connect(o.kind)
                    setOpen(false)
                  }}
                >
                  {o.label}
                </button>
              ))}
              {!realWallets.length &&
                (isMobile ? (
                  mobileDeepLinks().map((l) => (
                    <a key={l.href} className="wallet__item" href={l.href} role="menuitem">
                      {l.label}
                    </a>
                  ))
                ) : (
                  <p className="wallet__hint">
                    No Solana wallet found. Install{' '}
                    <a href="https://phantom.app" target="_blank" rel="noreferrer">
                      Phantom
                    </a>{' '}
                    or{' '}
                    <a href="https://solflare.com" target="_blank" rel="noreferrer">
                      Solflare
                    </a>
                    , or use Brave.
                  </p>
                ))}
            </>
          )}
          {error && <p className="wallet__error">{error}</p>}
        </div>
      )}
    </div>
  )
}
