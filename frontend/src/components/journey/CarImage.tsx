import { useState } from 'react'

/** SIXT's photo, or the category name if there is none or it fails to load. */
export function CarImage({ src, alt, category }: { src: string | null; alt: string; category: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) return <span aria-hidden="true">{category}</span>
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />
}
