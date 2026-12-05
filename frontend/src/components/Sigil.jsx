export default function Sigil({ size = 72, glow = true }) {
  return (
    <div className={`sigil ${glow ? 'sigil--glow' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 64 64" width="100%" height="100%">
        <circle cx="32" cy="32" r="30" fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.75" />
        <path d="M21 24h22L32 43z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M25 30.5h14" stroke="currentColor" strokeWidth="2.2" />
      </svg>
    </div>
  )
}
