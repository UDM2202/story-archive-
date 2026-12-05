import { useCallback, useEffect, useRef, useState } from 'react'
import EmberCanvas from '../components/EmberCanvas'
import SealReveal from '../components/SealReveal'
import WalletButton from '../components/WalletButton'
import { MuteToggle } from '../components/Header'
import { api } from '../lib/api'
import { forgeAudio } from '../lib/audio'
import { useConfig } from '../lib/config'
import { countWords, sealMessage, storyHash, truncateWords } from '../lib/messages'
import { useWallet } from '../lib/wallet'

const DRAFT_KEY = 'oa.forge.draft'

function loadDraft() {
  try {
    return JSON.parse(localStorage.getItem(DRAFT_KEY)) || { title: '', body: '' }
  } catch {
    return { title: '', body: '' }
  }
}

export default function Forge() {
  const { word_cap: cap, min_words: minWords, title_max: titleMax } = useConfig()
  const { address, signMessage } = useWallet()
  const [title, setTitle] = useState(() => loadDraft().title)
  const [body, setBody] = useState(() => loadDraft().body)
  const [status, setStatus] = useState('') // '', 'signing', 'sealing'
  const [error, setError] = useState('')
  const [sealed, setSealed] = useState(null)
  const [strike, setStrike] = useState(false)
  const [shake, setShake] = useState(false)
  const prevMode = useRef('idle')

  const words = countWords(body)
  const mode = body.length === 0 ? 'idle' : words >= cap ? 'enraged' : 'active'

  // ---- sound follows the Forge's state ----
  useEffect(() => {
    const prev = prevMode.current
    if (mode === prev) return
    if (mode === 'idle') forgeAudio.stopCrackle()
    else {
      forgeAudio.startCrackle()
      forgeAudio.setCrackleIntensity(mode === 'enraged')
      if (mode === 'enraged') forgeAudio.roar()
    }
    prevMode.current = mode
  }, [mode])

  useEffect(() => () => forgeAudio.stopCrackle(), [])

  useEffect(() => {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ title, body }))
  }, [title, body])

  const rage = useCallback(() => {
    setShake(true)
    setTimeout(() => setShake(false), 380)
  }, [])

  const onBody = (e) => {
    const next = e.target.value
    const n = countWords(next)
    if (n > cap) {
      // Locked: at the cap no new words may be added; a paste that overshoots is cut at the cap.
      if (words >= cap) {
        rage()
        return
      }
      setBody(truncateWords(next, cap))
      rage()
      return
    }
    if (words >= cap && next.length > body.length && n >= cap) {
      rage()
      return
    }
    setBody(next)
  }

  const cleanTitle = title.trim()
  const cleanBody = body.trim()
  const ready = cleanTitle.length > 0 && countWords(cleanBody) >= minWords && !status

  const seal = async () => {
    if (!ready || !address) return
    setError('')
    forgeAudio.anvil()
    setStrike(true)
    setTimeout(() => setStrike(false), 700)
    try {
      setStatus('signing')
      const sha = await storyHash(cleanTitle, cleanBody)
      const { nonce } = await api.nonce(address)
      const signature = await signMessage(sealMessage(address, sha, nonce))
      setStatus('sealing')
      const story = await api.seal({ wallet: address, title: cleanTitle, body: cleanBody, nonce, signature })
      setSealed(story)
      setTitle('')
      setBody('')
      localStorage.removeItem(DRAFT_KEY)
    } catch (e) {
      setError(e.message || 'The seal did not take. Try again.')
    } finally {
      setStatus('')
    }
  }

  const pct = Math.min(100, (words / cap) * 100)

  return (
    <main className="page page--narrow">
      <section className="hero hero--compact">
        <p className="eyebrow">The Forge</p>
        <h1 className="hero__title">Tell a story. Seal it forever.</h1>
        <p className="hero__lede">
          Your words are pinned to permanent storage and bound to a Gem or Ore token rolled at the moment of sealing.
        </p>
      </section>

      <div className={`forge forge--${mode} ${shake ? 'forge--shake' : ''} ${strike ? 'forge--strike' : ''}`}>
        <EmberCanvas mode={mode} />
        <div className="forge__chamber">
          <div className="forge__bar">
            <span className="forge__state" aria-live="polite">
              {mode === 'idle' && 'The embers are dormant'}
              {mode === 'active' && 'The Forge is lit'}
              {mode === 'enraged' && 'The Forge is enraged. Your word limit is reached'}
            </span>
            <MuteToggle />
          </div>
          <label htmlFor="forge-title" className="sr-only">
            Title
          </label>
          <input
            id="forge-title"
            className="forge__title"
            placeholder="Title"
            maxLength={titleMax}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onFocus={() => forgeAudio.ensure()}
          />
          <label htmlFor="forge-body" className="sr-only">
            Story
          </label>
          <textarea
            id="forge-body"
            className="forge__body"
            placeholder="Begin your story…"
            value={body}
            onChange={onBody}
            onKeyDown={() => forgeAudio.ensure()}
            aria-describedby="forge-count"
            spellCheck
          />
          <div className="forge__foot">
            <div className="meter" aria-hidden="true">
              <div className="meter__fill" style={{ width: `${pct}%` }} />
            </div>
            <span id="forge-count" className={`forge__count ${mode === 'enraged' ? 'is-max' : ''}`}>
              {words.toLocaleString()} / {cap.toLocaleString()} words
              {words > 0 && words < minWords && <span className="muted"> · {minWords - words} more to seal</span>}
            </span>
          </div>
        </div>
      </div>

      <div className="forge__actions">
        {address ? (
          <button type="button" className="btn btn--gold btn--block btn--lg" onClick={seal} disabled={!ready}>
            {status === 'signing' ? 'Sign in your wallet…' : status === 'sealing' ? 'Sealing…' : 'Seal in the Archive'}
          </button>
        ) : (
          <>
            <p className="muted small center">Connect a Solana wallet to seal. No account, no password.</p>
            <WalletButton block />
          </>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </div>

      {sealed && <SealReveal story={sealed} onClose={() => setSealed(null)} />}
    </main>
  )
}
