import clsx from 'clsx'
import { CalendarCheck, Ear, MicOff, Menu, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import sixtLogo from '../../assets/brand/sixt-logo-white.svg'
import { navigationLinks } from '../../lib/navigation'
import { useBookings } from '../../store/bookings'
import { useWake } from '../../store/wake'
import '../bookings/bookings.css'

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const { pathname } = useLocation()
  const { bookings, loaded, load } = useBookings()
  const wakeStatus = useWake((s) => s.status)
  const wakeTitle =
    wakeStatus === 'blocked'
      ? 'Microphone is blocked. Allow it for this site to talk to MATE by saying "Hey MATE".'
      : wakeStatus === 'handling'
        ? 'MATE is listening'
        : 'Say "Hey MATE" to start talking. The microphone listens while this page is open.'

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
      <Link to="/" className="orbit-wordmark" aria-label="SIXT Automate home" onClick={() => setMenuOpen(false)}>
        <img src={sixtLogo} alt="" className="orbit-logo" width={83} height={34} />
        <span aria-hidden="true">Automate</span>
      </Link>
      <nav
        id="main-navigation"
        aria-label="Main"
        className={clsx('orbit-nav xl:ml-auto', menuOpen ? 'flex' : 'hidden', 'xl:flex')}
      >
        {navigationLinks.map(({ label, to }) => (
          <Link
            key={label}
            to={to}
            aria-current={to !== '/' && pathname === to ? 'page' : undefined}
            onClick={() => setMenuOpen(false)}
          >
            {label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-1 xl:ml-6">
        {wakeStatus !== 'unsupported' && (
          <span
            className={clsx('header-wake', wakeStatus !== 'blocked' && 'is-on', wakeStatus === 'handling' && 'is-heard')}
            title={wakeTitle}
          >
            {wakeStatus === 'blocked' ? <MicOff size={18} aria-hidden="true" /> : <Ear size={18} aria-hidden="true" />}
            <span className="header-wake__label">{wakeStatus === 'blocked' ? 'Mic blocked' : 'Hey MATE'}</span>
            {wakeStatus !== 'blocked' && <span className="header-wake__dot" aria-hidden="true" />}
            <span className="sr-only" role="status">{wakeTitle}</span>
          </span>
        )}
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
          className="grid size-11 cursor-pointer place-items-center rounded-full xl:hidden"
        >
          {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>
    </header>
  )
}
