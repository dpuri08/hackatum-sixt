import { useState } from 'react'

/** SIXT photos load through our backend, because some browsers and networks block sixt.com images. */
const proxied = (src: string) => `/api/v1/images?url=${encodeURIComponent(src)}`

/**
 * The car photo. Tries our backend first, then SIXT directly, and finally shows the category name,
 * so a card never shows a broken image.
 */
export function CarImage({ src, alt, category }: { src: string | null; alt: string; category: string }) {
  const [attempt, setAttempt] = useState(0)
  const sources = src ? (src.startsWith('https://') ? [proxied(src), src] : [src]) : []
  const current = sources[attempt]
  if (!current) return <span aria-hidden="true">{category}</span>
  return <img key={current} src={current} alt={alt} draggable={false} onError={() => setAttempt((a) => a + 1)} />
}
