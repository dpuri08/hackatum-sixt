import { Briefcase, Check, RotateCcw, Undo2, Users, X, Zap } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import type { Recommendation } from '../../lib/api'
import { money, TAG_LABEL } from '../../lib/format'
import { CarImage } from '../journey/CarImage'
import { classifyRelease, swipeProgress } from './gesture'
import './deck.css'

type Phase = 'idle' | 'dragging' | 'exiting' | 'chosen'

const EXIT_MS = 320
const SNAP_MS = 200
const ROTATION_DEG_PER_PX = 0.05
const STACK = 3 // cards rendered: the top one and two peeking behind it

type CarDeckProps = {
  recommendations: Recommendation[]
  busy: boolean
  /** Swipe right, ✓ or →: the customer wants this car. Opens the quote; it never books. */
  onChoose: (offerId: string) => Promise<void> | void
  onShowList: () => void
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Swipe deck for the ranked cars, built on the gesture rules of Mansur's card swiper.
 * Mouse, touch and pen all use pointer events; buttons and arrow keys do the same as swipes.
 */
export function CarDeck({ recommendations, busy, onChoose, onShowList }: CarDeckProps) {
  const [index, setIndex] = useState(0)
  const [skipped, setSkipped] = useState<number[]>([])
  const [phase, setPhase] = useState<Phase>('idle')
  const [dx, setDx] = useState(0)
  const [returning, setReturning] = useState(false)
  const [cardWidth, setCardWidth] = useState(320)
  const startX = useRef(0)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const current = recommendations[index]
  const done = current === undefined
  const progress = swipeProgress(dx, cardWidth)

  const exit = (result: 'skip' | 'book') => {
    if (phase !== 'idle' && phase !== 'dragging') return
    if (!current || busy) return
    const offer = current.offer.offer_id
    const ms = reducedMotion() ? 0 : EXIT_MS
    setReturning(false)
    setDx((result === 'book' ? 1 : -1) * (window.innerWidth + cardWidth))
    setPhase('exiting')
    timer.current = window.setTimeout(() => {
      if (result === 'book') {
        setPhase('chosen')
        // On success the quote replaces the deck. If the request fails, put the card back.
        void Promise.resolve(onChoose(offer)).then(() => {
          setPhase('idle')
          setDx(0)
        })
      } else {
        setSkipped((s) => [...s, index])
        setIndex((i) => i + 1)
        setDx(0)
        setPhase('idle')
      }
    }, ms)
  }

  const undo = () => {
    if (phase !== 'idle' || !skipped.length || busy) return
    setIndex(skipped[skipped.length - 1])
    setSkipped((s) => s.slice(0, -1))
    setReturning(true) // plays the slide-back animation on the restored card
  }

  const restart = () => {
    setIndex(0)
    setSkipped([])
    setReturning(false)
    setPhase('idle')
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (phase !== 'idle' || busy || (e.pointerType === 'mouse' && e.button !== 0)) return
    startX.current = e.clientX
    setCardWidth(e.currentTarget.offsetWidth)
    e.currentTarget.setPointerCapture(e.pointerId)
    setReturning(false)
    setPhase('dragging')
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (phase === 'dragging') setDx(e.clientX - startX.current)
  }
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (phase !== 'dragging') return
    const result = classifyRelease(e.clientX - startX.current, cardWidth)
    if (result === 'skip' || result === 'book') return exit(result)
    setDx(0)
    setPhase('idle')
  }
  // The browser took over (e.g. the customer scrolled vertically on a phone).
  const onPointerCancel = () => {
    if (phase !== 'dragging') return
    setDx(0)
    setPhase('idle')
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget) return // let buttons handle their own keys
    if (e.key === 'ArrowLeft') exit('skip')
    else if (e.key === 'ArrowRight') exit('book')
    else if (e.key === 'z' || e.key === 'Backspace') undo()
    else return
    e.preventDefault()
  }

  if (done) {
    return (
      <div className="deck deck--done" role="region" aria-label="Car options">
        <div className="deck-end">
          <span className="idea-cloud__number">THAT'S EVERY CAR</span>
          <h3>You've seen all {recommendations.length} options for this trip.</h3>
          <p>Go through them again, compare them side by side, or tell ORBIT below what to change.</p>
          <div className="journey-actions">
            <button type="button" className="journey-button" onClick={restart}>
              <RotateCcw size={16} aria-hidden="true" /> Go through again
            </button>
            <button type="button" className="journey-button journey-button--quiet" onClick={onShowList}>
              View as list
            </button>
          </div>
        </div>
      </div>
    )
  }

  const transitionMs = phase === 'dragging' ? 0 : phase === 'exiting' ? EXIT_MS : SNAP_MS
  const stack = recommendations.slice(index, index + STACK)
  const lift = Math.min(1, Math.abs(progress)) // the next card rises as the top one leaves

  return (
    <div
      className="deck"
      role="region"
      aria-roledescription="card deck"
      aria-label="Car options. Use the left and right arrow keys to skip or choose, Z to undo."
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <p className="deck-count" aria-live="polite">
        <span className="sr-only">
          {current.offer.name}, {money(current.offer.price_total)} total.{' '}
        </span>
        Car {index + 1} of {recommendations.length}
      </p>

      <div className="deck-stage">
        {stack
          .map((rec, depth) => {
            const top = depth === 0
            const d = top ? 0 : Math.max(0, depth - lift)
            const style: CSSProperties = top
              ? {
                  transform: `translateX(${dx}px) rotate(${dx * ROTATION_DEG_PER_PX}deg)`,
                  transition: transitionMs && !reducedMotion() ? `transform ${transitionMs}ms ease-out` : 'none',
                }
              : {
                  transform: `translateY(${d * 14}px) scale(${1 - d * 0.05})`,
                  opacity: 1 - d * 0.3,
                  transition: phase === 'dragging' ? 'none' : `transform ${SNAP_MS}ms ease-out, opacity ${SNAP_MS}ms ease-out`,
                }
            return (
              <div
                key={rec.offer.offer_id}
                className={`deck-card${top ? ' is-top' : ''}${top && returning ? ' is-returning' : ''}${top && phase === 'dragging' ? ' is-dragging' : ''}`}
                style={style}
                aria-hidden={!top}
                onPointerDown={top ? onPointerDown : undefined}
                onPointerMove={top ? onPointerMove : undefined}
                onPointerUp={top ? onPointerUp : undefined}
                onPointerCancel={top ? onPointerCancel : undefined}
                onDragStart={(e) => e.preventDefault()}
              >
                <DeckCardFace rec={rec} />
                {top && <SwipeStamps progress={progress} />}
              </div>
            )
          })
          .reverse()}
      </div>

      <div className="deck-controls">
        <button type="button" className="deck-control deck-control--skip" onClick={() => exit('skip')} disabled={busy || phase !== 'idle'}>
          <X size={22} aria-hidden="true" />
          <span>Skip</span>
        </button>
        <button type="button" className="deck-control deck-control--undo" onClick={undo} disabled={busy || phase !== 'idle' || !skipped.length}>
          <Undo2 size={18} aria-hidden="true" />
          <span>Undo</span>
        </button>
        <button type="button" className="deck-control deck-control--choose" onClick={() => exit('book')} disabled={busy || phase !== 'idle'}>
          <Check size={22} aria-hidden="true" />
          <span>{phase === 'chosen' ? 'Getting quote…' : 'Choose'}</span>
        </button>
      </div>
      <p className="deck-hint">
        Swipe right to choose, left to skip ·{' '}
        <button type="button" className="deck-link" onClick={onShowList}>
          View as list
        </button>
      </p>
    </div>
  )
}

function DeckCardFace({ rec }: { rec: Recommendation }) {
  const { offer } = rec
  return (
    <article className="deck-face">
      <div className="deck-face__image">
        <CarImage src={offer.image_url} alt={offer.name} category={offer.category} />
        <div className="deck-face__tags">
          {rec.tags.map((t) => (
            <span key={t} className={`journey-tag${t === 'best_match' ? ' journey-tag--best' : ''}`}>
              {TAG_LABEL[t]}
            </span>
          ))}
        </div>
      </div>
      <div className="deck-face__body">
        <div className="deck-face__title">
          <div>
            <h3>{offer.name}</h3>
            <p className="journey-car__similar">or similar · {offer.category}</p>
          </div>
          <div className="deck-face__price">
            <strong>{money(offer.price_total)}</strong>
            <span>
              total{offer.price_per_day ? ` · ${money(offer.price_per_day, true)}/day` : ''}
            </span>
          </div>
        </div>
        <ul className="journey-car__specs" aria-label="Vehicle details">
          <li><Users size={14} aria-hidden="true" /> {offer.seats} seats</li>
          <li><Briefcase size={14} aria-hidden="true" /> {offer.bags} bags</li>
          <li>{offer.transmission.toLowerCase()}</li>
          {offer.electric && <li><Zap size={14} aria-hidden="true" /> electric</li>}
        </ul>
        <ul className="journey-car__reasons">
          {rec.reasons.slice(0, 3).map((r) => (
            <li key={r.code + r.text}>{r.text}</li>
          ))}
        </ul>
        {offer.is_sample && <p className="deck-face__sample">Sample price</p>}
      </div>
    </article>
  )
}

/** "SKIP" / "CHOOSE" stamps that fade in with the drag, so the customer sees what a release will do. */
function SwipeStamps({ progress }: { progress: number }) {
  return (
    <div className="deck-stamps" aria-hidden="true">
      <span className="deck-stamp deck-stamp--choose" style={{ opacity: Math.max(0, progress) }}>
        Choose
      </span>
      <span className="deck-stamp deck-stamp--skip" style={{ opacity: Math.max(0, -progress) }}>
        Skip
      </span>
    </div>
  )
}
