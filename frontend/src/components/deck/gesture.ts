// Swipe rules from Mansur's card swiper (backend-mansur branch), unchanged.

/** A card counts as swiped once it has been dragged this fraction of its width. */
export const SWIPE_THRESHOLD = 1 / 3

/** A release closer than this to the start point counts as a click (absorbs hand jitter). */
export const CLICK_TOLERANCE_PX = 3

export type ReleaseResult = 'click' | 'skip' | 'book' | 'snapBack'

/** Decides what a release means, given the horizontal drag distance and the card width. */
export function classifyRelease(dx: number, cardWidth: number): ReleaseResult {
  const threshold = cardWidth * SWIPE_THRESHOLD
  if (dx >= threshold) return 'book'
  if (dx <= -threshold) return 'skip'
  if (Math.abs(dx) < CLICK_TOLERANCE_PX) return 'click'
  return 'snapBack'
}

/** Signed swipe progress in [-1, 1]: reaches ±1 exactly when a release would skip (-1) or book (+1). */
export function swipeProgress(dx: number, cardWidth: number): number {
  const threshold = cardWidth * SWIPE_THRESHOLD
  if (!threshold) return 0
  return Math.max(-1, Math.min(1, dx / threshold))
}
