import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import GemBadge from '../components/GemBadge'
import { api } from '../lib/api'
import { burnMessage, formatDate, shortAddr } from '../lib/messages'
import { useWallet } from '../lib/wallet'

function Field({ label, value, mono = true, href }) {
  if (!value) return null
  return (
    <div className="record__row">
      <dt>{label}</dt>
      <dd className={mono ? 'mono' : ''}>
        {href ? (
          <a href={href} target="_blank" rel="noreferrer">
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  )
}

export default function Reader() {
  const { id } = useParams()
  const { address, signMessage } = useWallet()
  const [story, setStory] = useState(null)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [burning, setBurning] = useState(false)
  const [burnError, setBurnError] = useState('')

  useEffect(() => {
    setStory(null)
    setError('')
    api
      .story(id, address || undefined)
      .then(setStory)
      .catch((e) => setError(e.message))
  }, [id, address])

  const burn = async () => {
    setBurning(true)
    setBurnError('')
    try {
      const { nonce } = await api.nonce(address)
      const signature = await signMessage(burnMessage(address, story.id, nonce))
      setStory(await api.burn(story.id, { wallet: address, nonce, signature }))
      setConfirming(false)
    } catch (e) {
      setBurnError(e.message || 'The burn was not completed.')
    } finally {
      setBurning(false)
    }
  }

  if (error)
    return (
      <main className="page page--narrow">
        <div className="empty">
          <p>{error}</p>
          <Link to="/" className="btn btn--ghost">
            Back to the Archive
          </Link>
        </div>
      </main>
    )
  if (!story) return <div className="page-state">Unsealing…</div>

  const isHolder = address && address === story.current_holder
  const burned = story.status === 'Burned'
  const r = story.record

  return (
    <main className="page page--narrow">
      <Link to="/" className="back">
        ← The Archive
      </Link>
      <article className={`reader ${burned ? 'reader--burned' : ''}`}>
        <header className="reader__head">
          <GemBadge gem={story.gem} size={26} />
          <h1 className="reader__title">{story.title}</h1>
          <p className="muted small">
            Sealed {formatDate(story.sealed_at)} by <span className="mono">{shortAddr(story.author_wallet)}</span> ·{' '}
            {story.word_count} words
          </p>
          {burned && <p className="burned-banner">This relic was burned by its holder. Only you can still see it.</p>}
        </header>
        <div className="reader__body">
          {story.body.split(/\n{2,}/).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </article>

      <details className="record">
        <summary>On-chain Story Record</summary>
        <dl>
          <Field label="Story ID" value={r.story_id} />
          <Field label="Record PDA" value={r.pda_address} />
          <Field label="Current holder" value={r.current_holder_wallet} />
          <Field label="Gem/Ore mint" value={r.gem_mint_address} />
          <Field label="Storage URI" value={r.storage_uri} href={r.storage_url} />
          <Field label="SHA-256" value={r.sha256_hash} />
          <Field label="Status" value={r.status} mono={false} />
          <Field label="Seal tx" value={r.seal_tx} />
          <Field label="Burn tx" value={r.burn_tx} />
          <Field label="Roll" value={`${story.roll.value} / 9999`} mono={false} />
          <Field
            label="Roll proof"
            value={story.roll.verified ? 'Signature verified by the roll signer' : 'Signature could not be verified'}
            mono={false}
          />
        </dl>
      </details>

      {isHolder && !burned && (
        <section className="danger">
          <h2>Return it to the fire</h2>
          <p className="muted">
            You hold the {story.gem.name} bound to this story. Burning destroys one unit of that token and removes the
            story from the public Archive. This cannot be undone.
          </p>
          {!confirming ? (
            <button type="button" className="btn btn--danger" onClick={() => setConfirming(true)}>
              Burn this relic
            </button>
          ) : (
            <div className="danger__confirm">
              <button type="button" className="btn btn--danger" onClick={burn} disabled={burning}>
                {burning ? 'Burning…' : 'Yes, burn it forever'}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setConfirming(false)} disabled={burning}>
                Keep it
              </button>
            </div>
          )}
          {burnError && <p className="form-error">{burnError}</p>}
        </section>
      )}
    </main>
  )
}
