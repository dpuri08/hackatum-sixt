import clsx from 'clsx'
import { Menu, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { navigationLinks } from '../../lib/navigation'

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)

  return (
    <header
      className="orbit-header relative z-20 flex h-20 shrink-0 items-center justify-between border-b border-line"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menuOpen) {
          setMenuOpen(false)
          toggleRef.current?.focus()
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false)
      }}
    >
      <Link to="/" className="orbit-wordmark" onClick={() => setMenuOpen(false)}>
        <span className="text-brand-orange">SIXT</span> ORBIT
      </Link>
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={menuOpen}
        aria-controls="main-navigation"
        aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
        onClick={() => setMenuOpen((open) => !open)}
        className="grid size-11 cursor-pointer place-items-center rounded-full md:hidden"
      >
        {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
      </button>
      <nav
        id="main-navigation"
        aria-label="Main"
        className={clsx('orbit-nav', menuOpen ? 'flex' : 'hidden', 'md:flex')}
      >
        {navigationLinks.map((label) => (
          <Link key={label} to="/chat">{label}</Link>
        ))}
      </nav>
    </header>
  )
}
