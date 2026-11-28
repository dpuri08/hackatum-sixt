import type { SwipeItem } from '../swiper/types.ts'

/**
 * A car shown on a swipe card and in the car-description window.
 * TODO: add the remaining real car data here (brand, stats, price...).
 *       The swiper only relies on `SwipeItem`, so adding fields needs no swiper changes;
 *       render them by passing `renderCard` to <CardSwiper>.
 */
export interface Car extends SwipeItem {
  name: string
  imageUrl: string
  /** Plain text; line breaks are kept when displayed. */
  description: string
}
