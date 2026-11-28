import { CalendarClock, MessageCircle, Star } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MatePanel } from '../components/bookings/MatePanel'
import { TripFeedback } from '../components/bookings/TripFeedback'
import { CarImage } from '../components/journey/CarImage'
import { SiteHeader } from '../components/layout/SiteHeader'
import type { Booking } from '../lib/api'
import { dateTime, money } from '../lib/format'
import { useBookings } from '../store/bookings'
import { useMateChat } from '../store/chat'
import '../components/bookings/bookings.css'

const PHASE_LABEL: Record<Booking['phase'], string> = {
  upcoming: 'Upcoming',
  in_progress: 'On the road',
  completed: 'Completed',
  cancelled: 'Cancelled',
}

export default function BookingsPage() {
  const { bookings, demoTools, loaded, error, load, endTripDemo } = useBookings()
  const changeBooking = useMateChat((s) => s.changeBooking)
  const resetMate = useMateChat((s) => s.reset)
  const [mateFor, setMateFor] = useState<string | null>(null)

  useEffect(() => {
    void load()
  }, [load])

  const openMate = (reference: string) => {
    setMateFor(reference)
    void changeBooking(reference)
  }
  const closeMate = () => {
    setMateFor(null)
    void resetMate()
    void load()
  }
  const refresh = useCallback(() => void load(), [load])

  const feedbackDue = bookings.filter((b) => b.feedback_due)
  const active = bookings.filter((b) => b.phase === 'upcoming' || b.phase === 'in_progress')
  const past = bookings.filter((b) => b.phase === 'completed' || b.phase === 'cancelled').reverse()

  return (
    <div className="orbit-page bookings-page min-h-dvh bg-ink text-white">
      <SiteHeader />
      <div className={`bookings-layout${mateFor ? ' has-mate' : ''}`}>
        <main className="bookings-main">
          <header className="bookings-intro">
            <p className="orbit-eyebrow">
              <span aria-hidden="true" className="orbit-dot" /> MATE
            </p>
            <h1>Manage and edit bookings</h1>
            <p>Your trips booked with MATE. To change or cancel one, just ask MATE.</p>
          </header>

          {feedbackDue.length > 0 && (
            <section className="bookings-section" aria-label="How was your trip?">
              {feedbackDue.map((b) => (
                <TripFeedback key={b.reference} booking={b} />
              ))}
            </section>
          )}

          {!loaded && <p className="bookings-empty" role="status">Loading your bookings…</p>}
          {error && <p className="bookings-empty" role="alert">{error}</p>}
          {loaded && !error && bookings.length === 0 && (
            <div className="bookings-empty">
              <p>No bookings yet. Tell MATE about your next trip and it will show up here.</p>
              <Link to="/" className="journey-button">Plan a trip with MATE</Link>
            </div>
          )}

          {active.length > 0 && (
            <section className="bookings-section" aria-labelledby="upcoming-heading">
              <h2 id="upcoming-heading">Upcoming</h2>
              {active.map((b) => (
                <BookingCard key={b.reference} booking={b} demoTools={demoTools} active={mateFor === b.reference} onChange={openMate} onEndTrip={endTripDemo} />
              ))}
            </section>
          )}

          {past.length > 0 && (
            <section className="bookings-section" aria-labelledby="past-heading">
              <h2 id="past-heading">Past and cancelled</h2>
              {past.map((b) => (
                <BookingCard key={b.reference} booking={b} demoTools={false} active={false} onChange={openMate} onEndTrip={endTripDemo} />
              ))}
            </section>
          )}
        </main>

        {mateFor && <MatePanel onClose={closeMate} onBookingChanged={refresh} />}
      </div>
    </div>
  )
}

type BookingCardProps = {
  booking: Booking
  demoTools: boolean
  active: boolean
  onChange: (reference: string) => void
  onEndTrip: (reference: string) => Promise<void>
}

function BookingCard({ booking: b, demoTools, active, onChange, onEndTrip }: BookingCardProps) {
  const sameReturn = b.return_location.id === b.pickup_location.id
  return (
    <article className={`booking-card is-${b.phase}${active ? ' is-active' : ''}`} aria-label={`Booking ${b.reference}`}>
      <div className="booking-card__image">
        <CarImage src={b.vehicle.image_url} alt={b.vehicle.name} category={b.vehicle.category} />
      </div>
      <div className="booking-card__body">
        <div className="booking-card__top">
          <span className={`booking-status booking-status--${b.phase}`}>{PHASE_LABEL[b.phase]}</span>
          <span className="booking-card__ref">{b.reference}</span>
        </div>
        <h3>
          {b.vehicle.name} <span className="journey-muted">or similar</span>
        </h3>
        <dl className="booking-card__trip">
          <div>
            <dt>Pickup</dt>
            <dd>{b.pickup_location.name}<br />{dateTime(b.pickup_at)}</dd>
          </div>
          <div>
            <dt>Return</dt>
            <dd>{sameReturn ? 'Same location' : b.return_location.name}<br />{dateTime(b.return_at)}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd>
              {money(b.total, true)}
              <br />
              <span className="journey-muted">{b.rental_days} day{b.rental_days === 1 ? '' : 's'}{b.is_sample ? ' · sample' : ''}</span>
            </dd>
          </div>
        </dl>

        {b.feedback && (
          <p className="booking-card__feedback" aria-label={`You rated this trip ${b.feedback.rating} out of 5`}>
            {Array.from({ length: 5 }, (_, i) => (
              <Star key={i} size={14} aria-hidden="true" className={i < b.feedback!.rating ? 'is-on' : undefined} />
            ))}
            {b.feedback.comment && <span>“{b.feedback.comment}”</span>}
          </p>
        )}

        <div className="booking-card__actions">
          {b.can_change ? (
            <>
              <button type="button" className="journey-button" onClick={() => onChange(b.reference)} disabled={active}>
                <MessageCircle size={16} aria-hidden="true" /> {active ? 'MATE is open' : 'Change with MATE'}
              </button>
              <span className="booking-card__deadline">
                <CalendarClock size={14} aria-hidden="true" /> Changes possible until {dateTime(b.change_deadline)}
              </span>
            </>
          ) : (
            b.phase !== 'completed' && b.change_blocked_reason && <span className="booking-card__deadline">{b.change_blocked_reason}</span>
          )}
          {demoTools && b.phase !== 'completed' && b.phase !== 'cancelled' && (
            <button type="button" className="booking-card__demo" onClick={() => void onEndTrip(b.reference)}>
              End trip now (demo)
            </button>
          )}
        </div>

        {b.history.length > 0 && (
          <details className="booking-card__history">
            <summary>History</summary>
            <ol>
              {b.history.map((h, i) => (
                <li key={i}>
                  <time dateTime={h.at}>{dateTime(h.at)}</time> {h.summary}
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
    </article>
  )
}
