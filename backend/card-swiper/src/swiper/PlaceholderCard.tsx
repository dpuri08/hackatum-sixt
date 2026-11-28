// PLACEHOLDER VISUAL: a plain colour rectangle (card background) with a plain colour circle (car image).
// TODO: replace with the real car card by passing `renderCard` to <CardSwiper>
//       (car image, name, brand, stats...). The swiper itself needs no changes for that.
import type { SwipeItem } from './types.ts'

const PLACEHOLDER_COLOURS = ['#f4a261', '#2a9d8f', '#e76f51', '#8ab17d', '#6d597a']

// Colour is derived from the id only so consecutive placeholder cards are visibly different.
function placeholderColour(id: string): string {
  let hash = 0
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) | 0
  return PLACEHOLDER_COLOURS[Math.abs(hash) % PLACEHOLDER_COLOURS.length]
}

export function PlaceholderCard({ item }: { item: SwipeItem }) {
  return (
    <div className="placeholder-card" style={{ background: placeholderColour(item.id) }}>
      <div className="placeholder-card__image" />
    </div>
  )
}
