// MOCK / DEV HARNESS — not production. Wires mock cars and placeholder events into the swiper.
import type { Car } from '../car/types.ts'
import { MOCK_CARS } from '../mock/mockCars.ts'
import {
  placeholderOpenBookingView,
  placeholderOpenDefaultView,
  placeholderShowCarDescription,
} from '../placeholders/events.ts'
import { CardSwiper } from '../swiper/CardSwiper.tsx'

export function DemoApp() {
  return (
    <CardSwiper<Car>
      items={MOCK_CARS}
      onShowDetails={placeholderShowCarDescription}
      onBook={placeholderOpenBookingView}
      onDepleted={placeholderOpenDefaultView}
    />
  )
}
