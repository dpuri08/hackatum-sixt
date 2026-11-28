import { Link } from 'react-router-dom'
import type { AmendContext, BookingHandoff, Quote } from '../../lib/api'
import { dateTime, money } from '../../lib/format'

type QuoteReviewProps = {
  quote: Quote
  busy: boolean
  /** Set while MATE is changing a stored booking: shows "was / now" and confirms the change instead. */
  amending?: AmendContext | null
  onConfirm: () => void
  onChangeCar: () => void
}

export function QuoteReview({ quote, busy, amending, onConfirm, onChangeCar }: QuoteReviewProps) {
  const sameReturn = quote.return_location.id === quote.pickup_location.id
  const diff = amending && amending.total.currency === quote.total.currency ? quote.total.amount - amending.total.amount : null
  return (
    <section className="journey-panel" aria-label={amending ? 'Your change' : 'Your quote'}>
      <span className="idea-cloud__number">{amending ? `CHANGE TO BOOKING ${amending.reference}` : 'YOUR QUOTE'}</span>
      <h3>{quote.vehicle_name} <span className="journey-muted">or similar</span></h3>
      <dl className="journey-trip">
        <div><dt>Pickup</dt><dd>{quote.pickup_location.name}<br />{dateTime(quote.pickup_at)}</dd></div>
        <div>
          <dt>Return</dt>
          <dd>{sameReturn ? 'Same location' : quote.return_location.name}<br />{dateTime(quote.return_at)}</dd>
        </div>
      </dl>
      {amending && (
        <dl className="journey-was">
          <div>
            <dt>Booked now</dt>
            <dd>
              {amending.vehicle_name}
              <br />
              {dateTime(amending.pickup_at)} – {dateTime(amending.return_at)}
              <br />
              {money(amending.total, true)}
            </dd>
          </div>
        </dl>
      )}
      <table className="journey-lines">
        <tbody>
          {quote.lines.map((line) => (
            <tr key={line.label}>
              <th scope="row">{line.label}</th>
              <td>{money(line.amount, true)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{amending ? 'New total' : 'Total'}, {quote.rental_days} day{quote.rental_days === 1 ? '' : 's'}</th>
            <td>{money(quote.total, true)}</td>
          </tr>
          {diff !== null && (
            <tr className="journey-lines__diff">
              <th scope="row">Difference</th>
              <td>
                {Math.abs(diff) < 0.01
                  ? 'No change'
                  : `${diff > 0 ? '+' : '−'}${money({ amount: Math.abs(diff), currency: quote.total.currency }, true)}`}
              </td>
            </tr>
          )}
        </tfoot>
      </table>
      {quote.note && <p className="journey-note">{quote.note}</p>}
      <div className="journey-actions">
        <button type="button" className="journey-button" disabled={busy} onClick={onConfirm}>
          {amending ? 'Confirm change' : 'Continue to checkout'}
        </button>
        <button type="button" className="journey-button journey-button--quiet" disabled={busy} onClick={onChangeCar}>
          Choose a different car
        </button>
      </div>
    </section>
  )
}

export function HandoffDone({ booking, amended }: { booking: BookingHandoff; amended: boolean }) {
  return (
    <section className="journey-panel" aria-label={amended ? 'Booking updated' : 'Checkout'}>
      <span className="idea-cloud__number">{amended ? 'BOOKING UPDATED' : 'READY FOR CHECKOUT'}</span>
      <h3>Reference {booking.reference}</h3>
      <p className="journey-note">{booking.message}</p>
      <div className="journey-actions">
        {booking.checkout_url && (
          <a className="journey-button" href={booking.checkout_url} target="_blank" rel="noreferrer">
            Open SIXT checkout
          </a>
        )}
        {!amended && (
          <Link className="journey-button journey-button--quiet" to="/bookings">
            Manage and edit bookings
          </Link>
        )}
      </div>
    </section>
  )
}
