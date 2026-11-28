import type { SwipeItem } from '../swiper/types.ts'

// Mirrors one element of `offers` in the SIXT MCP `GetOffers` result (field names as the server sends them).

export interface Money {
  currency_code: string
  value: number
}

export interface OfferPrice {
  display_amount: Money
  /** e.g. "total" or "/ day". */
  display_suffix: string
}

export interface VehicleImage {
  small_url: string
  medium_url: string
  large_url: string
}

export interface VehicleImageGroup {
  /** e.g. "sideview". */
  key: string
  images: VehicleImage[]
}

export interface Offer {
  offer_id: string
  offer_matrix_id: string
  /** e.g. "SEDAN", "SUV", "STATION_WAGON", "VAN". */
  group_type: string
  title: string
  /** e.g. "or similar | Wagon". */
  subtitle: string
  body_style: string
  vehicle_images_v2: VehicleImageGroup[]
  /** "manual" | "automatic". */
  transmission_type: string
  transmission_display: string
  passengers_count: number
  bags_count: number
  price_total: OfferPrice
  price_per_day: OfferPrice
  booking_url: string
  is_electric: boolean
  is_hybrid: boolean
}

/** A car shown on a swipe card and in the car-description window: a GetOffers offer with `id` = `offer_id`. */
export interface Car extends SwipeItem, Offer {}
