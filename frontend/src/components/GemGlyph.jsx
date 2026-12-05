/*
 * One facet drawing per Gem/Ore variant. Tier sets the material:
 *   Tier 1 - ash greys (raw ore)   Tier 2 - brushed gold   Tier 3 - bright gold relic
 *   Evolcarite - shifting gold/silver shimmer (animated in CSS)
 */
const SHAPES = {
  'raw-oren-nugget': 'M14 34 L10 22 L18 12 L32 9 L44 15 L48 28 L40 40 L24 42 Z',
  'tarnished-oren-shard': 'M28 6 L42 20 L36 44 L20 40 L16 22 Z',
  'slagstone-pebble': 'M10 28 C10 16 22 10 30 11 C42 12 48 20 46 30 C44 40 32 44 22 42 C14 40 10 36 10 28 Z',
  'ashen-copper-ore': 'M8 30 L14 16 L26 12 L30 18 L42 14 L48 26 L42 40 L28 44 L14 40 Z',
  'smelted-oren-ingot': 'M8 34 L16 18 L42 18 L50 34 Z',
  'obsidian-shard': 'M29 4 L40 22 L33 48 L22 30 Z',
  'oren-forged-sigil': 'M29 6 L48 18 L48 36 L29 48 L10 36 L10 18 Z',
  'deep-vein-quartz': 'M20 46 L16 18 L24 6 L32 18 L36 4 L44 16 L40 46 Z',
  geodrill: 'M29 4 L37 16 L34 16 L34 30 L40 30 L29 50 L18 30 L24 30 L24 16 L21 16 Z',
  'genesis-core': 'M29 5 L35 19 L50 20 L38 30 L42 46 L29 37 L16 46 L20 30 L8 20 L23 19 Z',
  'sovereign-obsidian': 'M10 20 L18 10 L40 10 L48 20 L29 48 Z',
  evolcarite: 'M29 3 L44 12 L50 28 L44 44 L29 51 L14 44 L8 28 L14 12 Z',
}

const FACETS = {
  'sovereign-obsidian': 'M10 20 L48 20 M18 10 L24 20 L29 48 L34 20 L40 10',
  'oren-forged-sigil': 'M29 6 L29 48 M10 18 L48 36 M48 18 L10 36',
  evolcarite: 'M29 3 L29 51 M8 28 L50 28 M14 12 L44 44 M44 12 L14 44',
  'genesis-core': 'M29 5 L29 37',
  'smelted-oren-ingot': 'M16 18 L20 26 L46 26 L42 18 M20 26 L8 34',
  'deep-vein-quartz': 'M24 6 L28 46 M36 4 L34 46',
  'obsidian-shard': 'M29 4 L29 32 L33 48',
}

export default function GemGlyph({ id, tier, size = 40, title }) {
  const gid = `g-${id}`
  const ultra = id === 'evolcarite'
  return (
    <svg
      className={`gem gem--t${tier} ${ultra ? 'gem--ultra' : ''}`}
      viewBox="0 0 58 54"
      width={size}
      height={size}
      role="img"
      aria-label={title || id}
    >
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" className="gem__s1" />
          <stop offset="55%" className="gem__s2" />
          <stop offset="100%" className="gem__s3" />
        </linearGradient>
      </defs>
      <path d={SHAPES[id] || SHAPES['raw-oren-nugget']} fill={`url(#${gid})`} className="gem__body" />
      {FACETS[id] && <path d={FACETS[id]} className="gem__facet" fill="none" />}
    </svg>
  )
}
