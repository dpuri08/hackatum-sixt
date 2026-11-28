import clsx from 'clsx'
import { CalendarCheck, Menu, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { navigationLinks } from '../../lib/navigation'
import { useBookings } from '../../store/bookings'
import '../bookings/bookings.css'

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const { bookings, loaded, load } = useBookings()

  useEffect(() => {
    if (!loaded) void load()
  }, [loaded, load])

  const upcoming = bookings.filter((b) => b.phase === 'upcoming' || b.phase === 'in_progress').length
  const feedbackDue = bookings.some((b) => b.feedback_due)
  const bookingsLabel = [
    'Manage and edit bookings',
    upcoming ? `${upcoming} upcoming` : '',
    feedbackDue ? 'MATE has a question about a past trip' : '',
  ]
    .filter(Boolean)
    .join(', ')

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
      <nav
        id="main-navigation"
        aria-label="Main"
        className={clsx('orbit-nav md:ml-auto', menuOpen ? 'flex' : 'hidden', 'md:flex')}
      >
        {navigationLinks.map((label) => (
          <Link key={label} to={label === 'My bookings' ? '/bookings' : '/'} onClick={() => setMenuOpen(false)}>
            {label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-1 md:ml-6">
        <Link to="/bookings" className="header-bookings" aria-label={bookingsLabel} title="Manage and edit bookings">
          <CalendarCheck size={24} aria-hidden="true" />
          {(upcoming > 0 || feedbackDue) && (
            <span className="header-bookings__badge" aria-hidden="true">
              {feedbackDue ? '?' : upcoming}
            </span>
          )}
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
      </div>
    </header>
  )
}
