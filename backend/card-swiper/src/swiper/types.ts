import type { ReactNode, Ref } from 'react'

/**
 * The only shape the swiper relies on. Any richer item type (e.g. `Car`) works
 * as long as it extends this, so the swiper never needs to change when the item grows.
 * `id` must be unique within `items` (it is used as the React key of the card).
 */
export interface SwipeItem {
  id: string
}

/**
 * Events emitted by the swiper. The host decides what each one does
 * (open a view, navigate, call the backend...). The swiper never imports views.
 */
export interface CardSwiperEvents<T extends SwipeItem> {
  /** The card was clicked. Intended for the car-description view. */
  onShowDetails: (item: T) => void
  /** The card was swiped right. The deck closes itself, then this fires. Intended for the booking view. */
  onBook: (item: T) => void
  /** Every card was swiped left (or `items` was empty). Fires once. Intended for the default view. */
  onDepleted: () => void
}

/**
 * Lets the host move the deck from outside (e.g. from the car-description window).
 * Both play the same exit animation as a swipe and fire the same events. Ignored unless the deck is idle.
 */
export interface CardSwiperHandle {
  /** Same as swiping the current card left. */
  skip: () => void
  /** Same as swiping the current card right. */
  book: () => void
}

export interface CardSwiperProps<T extends SwipeItem> extends CardSwiperEvents<T> {
  ref?: Ref<CardSwiperHandle>
  /**
   * Cards are shown in this order. The swiper keeps its own position and does not
   * reset when this array changes; to restart the deck, give <CardSwiper> a new `key`.
   */
  items: T[]
  /** Renders the card face. Defaults to the placeholder card. */
  renderCard?: (item: T) => ReactNode
}
