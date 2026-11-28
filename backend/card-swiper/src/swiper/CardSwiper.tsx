import { useEffect, useImperativeHandle, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from 'react'
import { classifyRelease, SWIPE_THRESHOLD } from './gesture.ts'
import { PlaceholderCard } from './PlaceholderCard.tsx'
import type { CardSwiperProps, SwipeItem } from './types.ts'
import './swiper.css'

type Phase = 'idle' | 'dragging' | 'exiting' | 'closed'

const SNAP_BACK_MS = 200
const EXIT_MS = 300
const ROTATION_DEG_PER_PX = 0.05

const defaultRenderCard = (item: SwipeItem) => <PlaceholderCard item={item} />

/**
 * Tinder-style deck: shows `items` one at a time.
 * - click          → onShowDetails(item)
 * - drag left ≥⅓   → next card (onDepleted() after the last one)
 * - drag right ≥⅓  → deck closes, then onBook(item)
 */
export function CardSwiper<T extends SwipeItem>({
  items,
  renderCard = defaultRenderCard,
  onShowDetails,
  onBook,
  onDepleted,
  ref,
}: CardSwiperProps<T>) {
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>('idle')
  const [dx, setDx] = useState(0)

  const cardRef = useRef<HTMLDivElement>(null)
  const startXRef = useRef(0)
  const exitTimerRef = useRef<number | undefined>(undefined)
  const depletedFiredRef = useRef(false)

  // Always call the latest callbacks, so hosts can pass inline functions.
  const eventsRef = useRef({ onShowDetails, onBook, onDepleted })
  useEffect(() => {
    eventsRef.current = { onShowDetails, onBook, onDepleted }
  })

  const current: T | undefined = items[index]
  const depleted = phase !== 'closed' && current === undefined

  useEffect(() => {
    if (depleted && !depletedFiredRef.current) {
      depletedFiredRef.current = true
      eventsRef.current.onDepleted()
    }
  }, [depleted])

  useEffect(() => () => window.clearTimeout(exitTimerRef.current), [])

  // Fly the card off-screen, then advance or close.
  const exitCard = (result: 'skip' | 'book', item: T) => {
    const width = cardRef.current?.offsetWidth ?? 0
    const direction = result === 'book' ? 1 : -1
    setDx(direction * (window.innerWidth + width))
    setPhase('exiting')
    exitTimerRef.current = window.setTimeout(() => {
      setDx(0)
      if (result === 'book') {
        setPhase('closed')
        eventsRef.current.onBook(item)
      } else {
        setIndex((i) => i + 1)
        setPhase('idle')
      }
    }, EXIT_MS)
  }

  useImperativeHandle(ref, () => ({
    skip: () => {
      if (phase === 'idle' && current !== undefined) exitCard('skip', current)
    },
    book: () => {
      if (phase === 'idle' && current !== undefined) exitCard('book', current)
    },
  }))

  // While the mouse button is held, the card follows the mouse (window listeners keep
  // tracking when the cursor leaves the card).
  useEffect(() => {
    if (phase !== 'dragging' || current === undefined) return
    const item = current

    const release = (clientX: number) => {
      const releaseDx = clientX - startXRef.current
      const width = cardRef.current?.offsetWidth ?? 0
      const result = classifyRelease(releaseDx, width)

      if (result === 'click' || result === 'snapBack') {
        setDx(0)
        setPhase('idle')
        if (result === 'click') eventsRef.current.onShowDetails(item)
        return
      }

      exitCard(result, item)
    }

    const onMove = (e: MouseEvent) => {
      // Button was released outside the browser window, so no mouseup arrived.
      if (e.buttons === 0) return release(e.clientX)
      setDx(e.clientX - startXRef.current)
    }
    const onUp = (e: MouseEvent) => release(e.clientX)

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [phase, current])

  const onMouseDown = (e: ReactMouseEvent) => {
    if (phase !== 'idle' || e.button !== 0) return
    startXRef.current = e.clientX
    setPhase('dragging')
  }

  if (phase === 'closed' || current === undefined) return null

  const transition =
    phase === 'dragging' ? 'none' : `transform ${phase === 'exiting' ? EXIT_MS : SNAP_BACK_MS}ms ease-out`

  // 0 at the center → 1 at the swipe threshold, per direction (drives the buttons' colour swap).
  const thresholdPx = (cardRef.current?.offsetWidth ?? 320) * SWIPE_THRESHOLD
  const rejectProgress = Math.min(Math.max(-dx / thresholdPx, 0), 1)
  const bookProgress = Math.min(Math.max(dx / thresholdPx, 0), 1)

  return (
    <div className="card-swiper">
      <div className={`card-swiper__stage${phase === 'dragging' ? ' card-swiper__stage--dragging' : ''}`}>
        <div
          key={current.id}
          ref={cardRef}
          className="card-swiper__card"
          style={{ transform: `translateX(${dx}px) rotate(${dx * ROTATION_DEG_PER_PX}deg)`, transition }}
          onMouseDown={onMouseDown}
          onDragStart={(e) => e.preventDefault()}
        >
          <div className="card-swiper__content">{renderCard(current)}</div>
        </div>
        {/* Stationary: a sibling of the card, centered on its bottom edge; same look/behaviour as the CarDetails buttons. */}
        <div className="card-swiper__actions">
          <button
            type="button"
            className="card-swiper__reject"
            style={{ '--progress': rejectProgress } as CSSProperties}
            aria-label="Reject"
            onClick={() => phase === 'idle' && exitCard('skip', current)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
          <button
            type="button"
            className="card-swiper__book"
            style={{ '--progress': bookProgress } as CSSProperties}
            aria-label="Book"
            onClick={() => phase === 'idle' && exitCard('book', current)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="21" r="1" />
              <circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.7 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  )
}
