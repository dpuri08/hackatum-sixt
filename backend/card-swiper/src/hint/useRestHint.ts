import { useEffect, useRef, useState } from 'react'
import { HINT_DELAY_MS, movedTooFar } from './hint.ts'

export interface RestHint {
  /** Where the mouse came to rest (client coordinates) once the hint should show, else null. */
  shownAt: { x: number; y: number } | null
  /** Report the mouse position over the hinted area. Too much movement restarts the wait. */
  move: (x: number, y: number) => void
  /** Hide the hint and forget the rest point (leave / press). */
  hide: () => void
}

/** Rest-detection behind every hover hint: shows after HINT_DELAY_MS without moving more than HINT_MOVE_TOLERANCE_PX. */
export function useRestHint(): RestHint {
  const [shownAt, setShownAt] = useState<{ x: number; y: number } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const rest = useRef<{ x: number; y: number } | null>(null)

  const clear = () => {
    window.clearTimeout(timer.current)
    timer.current = undefined
  }

  useEffect(() => clear, [])

  const move = (x: number, y: number) => {
    const r = rest.current
    if (r && !movedTooFar(r.x, r.y, x, y)) return
    clear()
    const point = { x, y }
    rest.current = point
    setShownAt(null)
    timer.current = window.setTimeout(() => setShownAt(point), HINT_DELAY_MS)
  }

  const hide = () => {
    clear()
    rest.current = null
    setShownAt(null)
  }

  return { shownAt, move, hide }
}
