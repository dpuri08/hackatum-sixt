// PLACEHOLDER EVENTS — not production. Each one only logs; none renders a fake view.
// Replace each with the real handler when its view exists. <CardSwiper> needs no changes:
// just pass the real callbacks as props.
import type { Car } from '../car/types.ts'

/** TODO: connect to the car-description view (open it with the given car). */
export function placeholderShowCarDescription(car: Car): void {
  console.info('[PLACEHOLDER EVENT] show car description', car)
}

/** TODO: connect to the booking view (open it with the given car; the swiper has already closed). */
export function placeholderOpenBookingView(car: Car): void {
  console.info('[PLACEHOLDER EVENT] open booking view', car)
}

/** TODO: connect to the default view (shown when no available cars are left). */
export function placeholderOpenDefaultView(): void {
  console.info('[PLACEHOLDER EVENT] open default view')
}
