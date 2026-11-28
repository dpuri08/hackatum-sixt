import { driveType, offerImageUrl, priceParts } from '../car/offer.ts'
import type { Car, OfferPrice } from '../car/types.ts'
import './carCard.css'

function Price({ price, variant }: { price: OfferPrice; variant: 'day' | 'total' }) {
  const { prefix, whole, rest, suffix } = priceParts(price)
  return (
    <span className={`car-card__price car-card__price--${variant}`}>
      <span className="car-card__price-minor">{prefix}</span>
      <span className="car-card__price-major">{whole}</span>
      <span className="car-card__price-minor">
        {rest} {suffix}
      </span>
    </span>
  )
}

/** Swipe-card face for a car offer: image, then row 1 (name + prices) and row 2 (specs). */
export function CarCard({ car }: { car: Car }) {
  // TODO: GPS / navigation and other features once the offer data includes them (GetOffers only has a has_navigation filter).
  const specs = [
    car.body_style,
    `${car.passengers_count} seats`,
    `${car.bags_count} bags`,
    driveType(car),
    car.transmission_display,
  ]
  return (
    <div className="car-card">
      <img className="car-card__image" src={offerImageUrl(car, 'medium')} alt={car.title} draggable={false} />
      <div className="car-card__info">
        <div className="car-card__row1">
          <h2 className="car-card__name">{car.title}</h2>
          <div className="car-card__prices">
            <Price price={car.price_per_day} variant="day" />
            <Price price={car.price_total} variant="total" />
          </div>
        </div>
        <ul className="car-card__row2">
          {specs.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}
