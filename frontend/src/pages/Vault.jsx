import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import GemGlyph from '../components/GemGlyph'
import WalletButton from '../components/WalletButton'
import Sigil from '../components/Sigil'
import { StoryCard } from './Archive'
import { api } from '../lib/api'
import { shortAddr } from '../lib/messages'
import { useWallet } from '../lib/wallet'

export default function Vault() {
  const { address } = useWallet()
  const [vault, setVault] = useState(null)
  const [error, setError] = useState('')
  const [showBurned, setShowBurned] = useState(false)

  useEffect(() => {
    if (!address) return
    setVault(null)
    setError('')
    api
      .vault(address)
      .then(setVault)
      .catch((e) => setError(e.message))
  }, [address])

  if (!address)
    return (
      <main className="page page--narrow">
        <div className="empty empty--panel">
          <Sigil size={60} />
          <h1 className="hero__title">Your Vault</h1>
          <p className="muted">Connect your wallet to see the Gems and Ores you hold and the stories bound to them.</p>
          <WalletButton block />
        </div>
      </main>
    )

  if (error) return <div className="page-state">{error}</div>
  if (!vault) return <div className="page-state">Opening your vault…</div>

  const held = vault.balances.reduce((n, b) => n + b.amount, 0)
  const active = vault.stories.filter((s) => s.status === 'Active')
  const burned = vault.stories.filter((s) => s.status === 'Burned')

  return (
    <main className="page">
      <section className="hero hero--compact">
        <p className="eyebrow">Personal Vault · {shortAddr(address)}</p>
        <h1 className="hero__title">Your Relics</h1>
        <p className="hero__lede">
          {held} {held === 1 ? 'token' : 'tokens'} held across {vault.balances.filter((b) => b.amount).length} of 12
          Gems &amp; Ores.
        </p>
      </section>

      {[1, 2, 3].map((tier) => (
        <section key={tier} className="tier">
          <h2 className="tier__title">
            Tier {tier} · {vault.balances.find((b) => b.tier === tier).tier_name}
          </h2>
          <div className="gems">
            {vault.balances
              .filter((b) => b.tier === tier)
              .map((b) => (
                <div
                  key={b.id}
                  className={`gem-tile ${b.amount ? 'is-held' : 'is-empty'} ${b.ultra_rare ? 'gem-tile--ultra' : ''}`}
                  title={b.lore}
                >
                  <GemGlyph id={b.id} tier={b.tier} size={46} title={b.name} />
                  <span className="gem-tile__name">{b.name}</span>
                  <span className="gem-tile__amt">×{b.amount}</span>
                </div>
              ))}
          </div>
        </section>
      ))}

      <section className="tier">
        <h2 className="tier__title">Bound Stories</h2>
        {active.length ? (
          <div className="grid">
            {active.map((s) => (
              <StoryCard key={s.id} story={s} />
            ))}
          </div>
        ) : (
          <div className="empty">
            <p>No stories are bound to this wallet yet.</p>
            <Link to="/forge" className="btn btn--outline">
              Enter the Forge
            </Link>
          </div>
        )}
        {burned.length > 0 && (
          <>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setShowBurned((s) => !s)}>
              {showBurned ? 'Hide' : 'Show'} burned relics ({burned.length})
            </button>
            {showBurned && (
              <div className="grid grid--burned">
                {burned.map((s) => (
                  <StoryCard key={s.id} story={s} />
                ))}
              </div>
            )}
          </>
        )}
      </section>
    </main>
  )
}
