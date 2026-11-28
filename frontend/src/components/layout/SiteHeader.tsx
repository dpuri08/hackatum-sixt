import clsx from 'clsx'
import { CalendarCheck, Ear, EarOff, Menu, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { navigationLinks } from '../../lib/navigation'
import { useBookings } from '../../store/bookings'
import { useWake } from '../../store/wake'
import '../bookings/bookings.css'

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const { bookings, loaded, load } = useBookings()
  const wake = useWake()
  const wakeUnavailable = wake.status === 'unsupported'
  const wakeTitle = wakeUnavailable
    ? 'Voice isn’t supported in this browser'
    : wake.status === 'blocked'
      ? 'Allow microphone access to use "Hey MATE"'
      : wake.enabled
        ? 'Listening for "Hey MATE". Click to switch off.'
        : 'Switch on hands-free: say "Hey MATE" to start talking. Uses the microphone while on.'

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
        <button
          type="button"
          className={clsx('header-wake', wake.enabled && 'is-on', wake.status === 'handling' && 'is-heard')}
          aria-pressed={wake.enabled}
          aria-label={wakeTitle}
          title={wakeTitle}
          disabled={wakeUnavailable}
          onClick={() => wake.setEnabled(!wake.enabled)}
        >
          {wake.enabled ? <Ear size={18} aria-hidden="true" /> : <EarOff size={18} aria-hidden="true" />}
          <span className="header-wake__label">Hey MATE</span>
          {wake.enabled && <span className="header-wake__dot" aria-hidden="true" />}
        </button>
        <span className="sr-only" role="status">
          {wake.status === 'waiting' ? 'Listening for Hey MATE' : wake.status === 'handling' ? 'MATE is listening' : wake.status === 'blocked' ? 'Microphone access was blocked' : ''}
        </span>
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
