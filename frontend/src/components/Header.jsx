import { NavLink } from 'react-router-dom'
import Sigil from './Sigil'
import WalletButton from './WalletButton'
import { useAudio } from '../lib/audio'

export function MuteToggle() {
  const { muted, toggle } = useAudio()
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={toggle}
      aria-pressed={muted}
      aria-label={muted ? 'Unmute forge sounds' : 'Mute forge sounds'}
      title={muted ? 'Sound off' : 'Sound on'}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 9h4l5-4v14l-5-4H4z" strokeLinejoin="round" />
        {muted ? (
          <path d="M16 9l5 6M21 9l-5 6" strokeLinecap="round" />
        ) : (
          <path d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12" strokeLinecap="round" />
        )}
      </svg>
    </button>
  )
}

export default function Header() {
  return (
    <header className="header">
      <div className="header__inner">
        <NavLink to="/" className="brand" aria-label="The Obsidian Archive, home">
          <Sigil size={34} glow={false} />
          <span className="brand__name">Obsidian Archive</span>
        </NavLink>
        <div className="header__tools">
          <MuteToggle />
          <WalletButton />
        </div>
      </div>
      <nav className="nav" aria-label="Main">
        <NavLink to="/" end className="nav__link">
          Archive
        </NavLink>
        <NavLink to="/forge" className="nav__link">
          The Forge
        </NavLink>
        <NavLink to="/vault" className="nav__link">
          My Vault
        </NavLink>
      </nav>
    </header>
  )
}
