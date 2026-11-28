import type { Car } from '../car/types.ts'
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

/** Modal window with the car image, its (scrollable) description and the back / reject / book buttons. */
export function CarDetails({ car, onBack, onReject, onBook }: CarDetailsProps) {
  return (
    <div className="car-details__backdrop">
      <div className="car-details" role="dialog" aria-label={car.name}>
        <button type="button" className="car-details__back" aria-label="Back" onClick={onBack}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>
        <img className="car-details__image" src={car.imageUrl} alt={car.name} />
        <h2 className="car-details__name">{car.name}</h2>
        <div className="car-details__description">{car.description}</div>
        <div className="car-details__actions">
          <button type="button" className="car-details__reject" aria-label="Reject" onClick={onReject}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
          <button type="button" className="car-details__book" aria-label="Book" onClick={onBook}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="21" r="1" />
              <circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
