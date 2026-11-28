import { formatPrice, offerImageUrl } from '../car/offer.ts'
import type { Car } from '../car/types.ts'
import { CursorHint, HoverHint } from '../hint/HoverHint.tsx'
import { useRestHint } from '../hint/useRestHint.ts'
import './carDetails.css'

export interface CarDetailsProps {
  car: Car
  /** Top-left button: return to the card-swiping view. */
  onBack: () => void
  /** Bottom-left button: reject the car. */
  onReject: () => void
  /** Bottom-right button: book the car. */
  onBook: () => void
}

/** Modal window with the car image, its (scrollable) specs and prices and the back / reject / book buttons. */
export function CarDetails({ car, onBack, onReject, onBook }: CarDetailsProps) {
  const backdropHint = useRestHint()

  return (
    <div
      className="car-details__backdrop"
      onClick={(e) => {
        // Clicking the darkened area (not the window) acts like Back.
        if (e.target === e.currentTarget) onBack()
      }}
      // The darkened area gets the same hint as Back; over the window it is hidden.
      onMouseMove={(e) => (e.target === e.currentTarget ? backdropHint.move(e.clientX, e.clientY) : backdropHint.hide())}
      onMouseLeave={backdropHint.hide}
      onMouseDown={backdropHint.hide}
    >
      {backdropHint.shownAt && <CursorHint text="Close details" at={backdropHint.shownAt} />}
      <div className="car-details" role="dialog" aria-label={car.title}>
        <HoverHint text="Close details" placement="bottom" align="start" className="car-details__back-hint">
          <button type="button" className="car-details__back" aria-label="Close details" onClick={onBack}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
          </button>
        </HoverHint>
        <img className="car-details__image" src={offerImageUrl(car, 'large')} alt={car.title} />
        <h2 className="car-details__name">{car.title}</h2>
        <div className="car-details__subtitle">{car.subtitle}</div>
        <dl className="car-details__description">
          <dt>Passengers</dt>
          <dd>{car.passengers_count}</dd>
          <dt>Bags</dt>
          <dd>{car.bags_count}</dd>
          <dt>Transmission</dt>
          <dd>{car.transmission_display}</dd>
          {(car.is_electric || car.is_hybrid) && (
            <>
              <dt>Drive</dt>
              <dd>{car.is_electric ? 'Electric' : 'Hybrid'}</dd>
            </>
          )}
          <dt>Price</dt>
          <dd>{formatPrice(car.price_per_day)}</dd>
          <dt>Total</dt>
          <dd>{formatPrice(car.price_total)}</dd>
        </dl>
        <div className="car-details__actions">
          <HoverHint text="Reject offer" align="start">
            <button type="button" className="car-details__reject" aria-label="Reject offer" onClick={onReject}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </HoverHint>
          <HoverHint text="Approve offer" align="end">
            <button type="button" className="car-details__book" aria-label="Approve offer" onClick={onBook}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="21" r="1" />
                <circle cx="20" cy="21" r="1" />
                <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
              </svg>
            </button>
          </HoverHint>
        </div>
      </div>
    </div>
  )
}
