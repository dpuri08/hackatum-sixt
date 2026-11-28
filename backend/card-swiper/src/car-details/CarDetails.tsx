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
        <button type="button" className="car-details__back" onClick={onBack}>
          ← Back
        </button>
        <img className="car-details__image" src={car.imageUrl} alt={car.name} />
        <h2 className="car-details__name">{car.name}</h2>
        <div className="car-details__description">{car.description}</div>
        <div className="car-details__actions">
          <button type="button" className="car-details__reject" onClick={onReject}>
            Reject
          </button>
          <button type="button" className="car-details__book" onClick={onBook}>
            Book
          </button>
        </div>
      </div>
    </div>
  )
}
