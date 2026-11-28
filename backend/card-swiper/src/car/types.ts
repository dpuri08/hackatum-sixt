import type { SwipeItem } from '../swiper/types.ts'

/**
 * A car shown on a swipe card.
 * TODO: add the real car data here (name, brand, stats, image, description...).
 *       The swiper only relies on `SwipeItem`, so adding fields needs no swiper changes;
 *       render them by passing `renderCard` to <CardSwiper>.
 */
export interface Car extends SwipeItem {}
