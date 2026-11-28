// The cross ends at y=320, above the info text (title + specs), so it never covers it.
const CROSS_LINES = [
  { x1: 28, y1: 320, x2: 292, y2: 28 }, // bottom-left → top-right
  { x1: 292, y1: 320, x2: 28, y2: 28 }, // bottom-right → top-left
]

// Centered on the image area (above the info text), about 230 px wide.
const CHECK_POINTS = '45,176 123,259 275,81'

/**
 * Overlay shown while dragging: a cross grows when dragging left (full = release rejects),
 * a checkmark is drawn when dragging right (full = release books).
 * `progress` is in [-1, 1], see swipeProgress(). Sized for the fixed 320x440 card.
 */
export function SwipeFeedback({ progress, transitionMs }: { progress: number; transitionMs: number }) {
  const reject = Math.max(0, -progress)
  const book = Math.max(0, progress)
  const transition = (p: number) => ({
    strokeDashoffset: 1 - p,
    opacity: p > 0 ? 1 : 0,
    transition: transitionMs > 0 ? `stroke-dashoffset ${transitionMs}ms ease-out` : 'none',
  })

  return (
    <svg className="swipe-feedback" viewBox="0 0 320 440" aria-hidden="true">
      {CROSS_LINES.map((line, i) => (
        <line key={i} {...line} pathLength={1} className="swipe-feedback__cross" style={transition(reject)} />
      ))}
      <polyline points={CHECK_POINTS} pathLength={1} className="swipe-feedback__check" style={transition(book)} />
    </svg>
  )
}
