import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import GemBadge from '../components/GemBadge'
import { api } from '../lib/api'
import { useConfig } from '../lib/config'
import { formatDate, shortAddr } from '../lib/messages'

const PAGE = 12

export function StoryCard({ story }) {
  return (
    <Link to={`/story/${story.id}`} className={`card card--t${story.gem.tier}`}>
      <div className="card__top">
        <GemBadge gem={story.gem} />
        <span className="muted small">{formatDate(story.sealed_at)}</span>
      </div>
      <h3 className="card__title">{story.title}</h3>
      <p className="card__excerpt">{story.excerpt}</p>
      <div className="card__meta">
        <span>by {shortAddr(story.author_wallet)}</span>
        <span>{story.word_count} words</span>
        {story.status === 'Burned' && <span className="burned-tag">Burned</span>}
      </div>
    </Link>
  )
}

export default function Archive() {
  const config = useConfig()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') || ''
  const tier = params.get('tier') || ''
  const variant = params.get('variant') || ''
  const sort = params.get('sort') || 'newest'

  const [draft, setDraft] = useState(q)
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const update = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    setParams(next, { replace: true })
  }

  useEffect(() => setDraft(q), [q])

  // debounce the search box into the URL
  useEffect(() => {
    const t = setTimeout(() => draft !== q && update({ q: draft.trim() }), 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft])

  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')
    api
      .stories({ q, tier, variant, sort, limit: PAGE, offset: 0 })
      .then((d) => {
        if (!live) return
        setItems(d.items)
        setTotal(d.total)
      })
      .catch((e) => live && setError(e.message))
      .finally(() => live && setLoading(false))
    return () => {
      live = false
    }
  }, [q, tier, variant, sort])

  const more = async () => {
    setLoading(true)
    try {
      const d = await api.stories({ q, tier, variant, sort, limit: PAGE, offset: items.length })
      setItems((prev) => [...prev, ...d.items])
      setTotal(d.total)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const variants = config.catalog.filter((v) => !tier || String(v.tier) === tier)

  return (
    <main className="page">
      <section className="hero">
        <p className="eyebrow">The Genesis Forge</p>
        <h1 className="hero__title">The Archive</h1>
        <p className="hero__lede">
          Every story here was sealed by its author and bound to a Gem or Ore token. They remain until their holder
          chooses to burn them.
        </p>
        <Link to="/forge" className="btn btn--outline">
          Enter the Forge
        </Link>
      </section>

      <section className="filters" aria-label="Filter the Archive">
        <input
          className="input"
          type="search"
          placeholder="Search titles, text or wallet"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="Search stories"
        />
        <div className="filters__row">
          <select
            className="select"
            value={tier}
            onChange={(e) => update({ tier: e.target.value, variant: '' })}
            aria-label="Tier"
          >
            <option value="">All tiers</option>
            {config.tiers.map((t) => (
              <option key={t.tier} value={t.tier}>
                Tier {t.tier} · {t.name}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={variant}
            onChange={(e) => update({ variant: e.target.value })}
            aria-label="Gem or Ore"
          >
            <option value="">All Gems &amp; Ores</option>
            {variants.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          <select className="select" value={sort} onChange={(e) => update({ sort: e.target.value })} aria-label="Sort">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </div>
      </section>

      <p className="muted small results-count" aria-live="polite">
        {loading && !items.length ? 'Searching the Archive…' : `${total} sealed ${total === 1 ? 'story' : 'stories'}`}
      </p>
      {error && <p className="form-error">{error}</p>}

      <section className="grid">
        {items.map((s) => (
          <StoryCard key={s.id} story={s} />
        ))}
      </section>

      {!loading && !items.length && !error && (
        <div className="empty">
          <p>No stories match. The Archive is waiting for yours.</p>
        </div>
      )}

      {items.length < total && (
        <div className="center">
          <button type="button" className="btn btn--ghost" onClick={more} disabled={loading}>
            {loading ? 'Loading…' : 'Show more'}
          </button>
        </div>
      )}
    </main>
  )
}
