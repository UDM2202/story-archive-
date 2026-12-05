import GemGlyph from './GemGlyph'

export default function GemBadge({ gem, size = 22 }) {
  return (
    <span className={`gem-badge gem-badge--t${gem.tier} ${gem.ultra_rare ? 'gem-badge--ultra' : ''}`}>
      <GemGlyph id={gem.id} tier={gem.tier} size={size} title={gem.name} />
      <span>{gem.name}</span>
    </span>
  )
}
