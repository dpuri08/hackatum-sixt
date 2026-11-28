// MOCK / DEV HARNESS — not production. Wires mock cars and placeholder events into the swiper,
// and shows how a host connects the car-description window to the deck.
import { useRef, useState } from 'react'
import type { Car } from '../car/types.ts'
import { CarCard } from '../car-card/CarCard.tsx'
import { CarDetails } from '../car-details/CarDetails.tsx'
import { MOCK_CARS } from '../mock/mockCars.ts'
import { placeholderOpenBookingView, placeholderOpenDefaultView } from '../placeholders/events.ts'
import { CardSwiper } from '../swiper/CardSwiper.tsx'
import type { CardSwiperHandle } from '../swiper/types.ts'

export function DemoApp() {
  const swiperRef = useRef<CardSwiperHandle>(null)
  const [detailsCar, setDetailsCar] = useState<Car | null>(null)

  return (
    <>
      <CardSwiper<Car>
        ref={swiperRef}
        items={MOCK_CARS}
        renderCard={(car) => <CarCard car={car} />}
        onShowDetails={setDetailsCar}
        onBook={placeholderOpenBookingView}
        onDepleted={placeholderOpenDefaultView}
      />
      {detailsCar && (
        <CarDetails
          car={detailsCar}
          onBack={() => setDetailsCar(null)}
          onReject={() => {
            setDetailsCar(null)
            swiperRef.current?.skip()
          }}
          onBook={() => {
            setDetailsCar(null)
            swiperRef.current?.book()
          }}
        />
      )}
    </>
  )
}
