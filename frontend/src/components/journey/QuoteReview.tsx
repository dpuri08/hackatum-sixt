import type { BookingHandoff, Quote } from '../../lib/api'
import { dateTime, money } from '../../lib/format'

type QuoteReviewProps = {
  quote: Quote
  busy: boolean
  onConfirm: () => void
  onChangeCar: () => void
}

export function QuoteReview({ quote, busy, onConfirm, onChangeCar }: QuoteReviewProps) {
  const sameReturn = quote.return_location.id === quote.pickup_location.id
  return (
    <section className="journey-panel" aria-label="Your quote">
      <span className="idea-cloud__number">YOUR QUOTE</span>
      <h3>{quote.vehicle_name} <span className="journey-muted">or similar</span></h3>
      <dl className="journey-trip">
        <div><dt>Pickup</dt><dd>{quote.pickup_location.name}<br />{dateTime(quote.pickup_at)}</dd></div>
        <div>
          <dt>Return</dt>
          <dd>{sameReturn ? 'Same location' : quote.return_location.name}<br />{dateTime(quote.return_at)}</dd>
        </div>
      </dl>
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
            <th scope="row">Total, {quote.rental_days} day{quote.rental_days === 1 ? '' : 's'}</th>
            <td>{money(quote.total, true)}</td>
          </tr>
        </tfoot>
      </table>
      {quote.note && <p className="journey-note">{quote.note}</p>}
      <div className="journey-actions">
        <button type="button" className="journey-button" disabled={busy} onClick={onConfirm}>
          Continue to checkout
        </button>
        <button type="button" className="journey-button journey-button--quiet" disabled={busy} onClick={onChangeCar}>
          Choose a different car
        </button>
      </div>
    </section>
  )
}

export function HandoffDone({ booking }: { booking: BookingHandoff }) {
  return (
    <section className="journey-panel" aria-label="Checkout">
      <span className="idea-cloud__number">READY FOR CHECKOUT</span>
      <h3>Reference {booking.reference}</h3>
      <p className="journey-note">{booking.message}</p>
      {booking.checkout_url && (
        <a className="journey-button" href={booking.checkout_url} target="_blank" rel="noreferrer">
          Open SIXT checkout
        </a>
      )}
    </section>
  )
}
