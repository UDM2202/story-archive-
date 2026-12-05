import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import GemGlyph from './GemGlyph'

const TIER_LINE = {
  1: 'Common Ore',
  2: 'Refined Alloy & Crystal',
  3: 'Masterwork Relic',
}

export default function SealReveal({ story, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    ref.current?.focus()
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const { gem } = story
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="reveal-title">
      <div className="modal__panel reveal" ref={ref} tabIndex={-1}>
        <p className="eyebrow">Sealed in the Archive</p>
        <div className={`reveal__gem reveal__gem--t${gem.tier} ${gem.ultra_rare ? 'reveal__gem--ultra' : ''}`}>
          <GemGlyph id={gem.id} tier={gem.tier} size={120} title={gem.name} />
        </div>
        <h2 id="reveal-title" className="reveal__name">
          {gem.name}
        </h2>
        <p className="reveal__tier">
          Tier {gem.tier} · {TIER_LINE[gem.tier]}
          {gem.ultra_rare && <strong className="ultra-tag">Ultra-Rare</strong>}
        </p>
        <p className="muted italic">
          “{story.title}” is now bound to this token in your wallet. Only its holder may ever return it to the fire.
        </p>
        <div className="reveal__actions">
          <Link to={`/story/${story.id}`} className="btn btn--outline">
            Read the sealed story
          </Link>
          <button type="button" className="btn btn--ghost" onClick={onClose}>
            Forge another
          </button>
        </div>
      </div>
    </div>
  )
}
