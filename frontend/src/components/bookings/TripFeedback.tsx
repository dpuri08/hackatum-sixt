import { Star } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { Booking } from '../../lib/api'
import { day } from '../../lib/format'
import { useBookings } from '../../store/bookings'

const LABELS = ['Poor', 'Okay', 'Good', 'Great', 'Excellent']

/** MATE asks how the trip went, once it has ended. */
export function TripFeedback({ booking, compact = false }: { booking: Booking; compact?: boolean }) {
  const sendFeedback = useBookings((s) => s.sendFeedback)
  const [rating, setRating] = useState(0)
  const [comment, setComment] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'error'>('idle')
  const name = `rating-${booking.reference}`

  const submit = async (event?: FormEvent) => {
    event?.preventDefault()
    if (!rating) return
    setState('sending')
    try {
      await sendFeedback(booking.reference, rating, comment.trim() || undefined)
    } catch {
      setState('error')
    }
  }

  return (
    <form className={`mate-feedback${compact ? ' mate-feedback--compact' : ''}`} onSubmit={submit}>
      <p className="mate-feedback__who">
        <span aria-hidden="true" className="orbit-dot" /> MATE
      </p>
      <p className="mate-feedback__question">
        How was your trip with the {booking.vehicle.name}?
        <span>
          {booking.pickup_location.name} · {day(booking.pickup_at)} – {day(booking.return_at)}
        </span>
      </p>
      <fieldset className="mate-stars">
        <legend className="sr-only">Rate your trip from 1 to 5 stars</legend>
        {LABELS.map((label, i) => (
          <label key={label} title={label}>
            <input
              type="radio"
              name={name}
              value={i + 1}
              checked={rating === i + 1}
              onChange={() => setRating(i + 1)}
              className="sr-only"
            />
            <Star size={compact ? 22 : 26} aria-hidden="true" className={i < rating ? 'is-on' : undefined} />
            <span className="sr-only">
              {i + 1} star{i ? 's' : ''}, {label}
            </span>
          </label>
        ))}
        {rating > 0 && <span className="mate-stars__label">{LABELS[rating - 1]}</span>}
      </fieldset>
      {!compact && (
        <label className="mate-feedback__comment">
          <span className="sr-only">Anything you'd like to tell MATE? (optional)</span>
          <textarea
            rows={2}
            maxLength={1000}
            placeholder="Anything you'd like to tell us? (optional)"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
        </label>
      )}
      <div className="mate-feedback__actions">
        <button type="submit" className="journey-button" disabled={!rating || state === 'sending'}>
          {state === 'sending' ? 'Sending…' : 'Send'}
        </button>
        {state === 'error' && <span role="alert">Couldn't send that. Please try again.</span>}
      </div>
    </form>
  )
}
