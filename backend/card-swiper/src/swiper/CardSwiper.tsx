import { useEffect, useImperativeHandle, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { classifyRelease, swipeProgress } from './gesture.ts'
import { PlaceholderCard } from './PlaceholderCard.tsx'
import { SwipeFeedback } from './SwipeFeedback.tsx'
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

  const transitionMs = phase === 'dragging' ? 0 : phase === 'exiting' ? EXIT_MS : SNAP_BACK_MS
  const transition = transitionMs ? `transform ${transitionMs}ms ease-out` : 'none'
  const progress = swipeProgress(dx, cardRef.current?.offsetWidth ?? 320)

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
          <div className="card-swiper__content">
            {renderCard(current)}
            <SwipeFeedback progress={progress} transitionMs={transitionMs} />
          </div>
        </div>
      </div>
    </div>
  )
}
