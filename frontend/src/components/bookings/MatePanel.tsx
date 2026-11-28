import { ArrowUp, Mic, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useHeyMate } from '../../hooks/useHeyMate'
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition'
import { useMateChat } from '../../store/chat'
import { JourneySteps } from '../journey/JourneySteps'

/** MATE, changing one booking. The only place a booking can be changed or cancelled. */
export function MatePanel({ onClose, onBookingChanged }: { onClose: () => void; onBookingChanged: () => void }) {
  const { view, busy, error, retry, pendingText, send, patchTrip, select, handoff, confirmCancel } = useMateChat()
  const [text, setText] = useState('')
  const speech = useSpeechRecognition(setText)
  const listening = speech.status === 'listening'
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const step = view?.next_step.type

  // "Hey MATE" while the panel is open: start the microphone, send when the customer stops talking.
  useHeyMate({
    ready: !busy && speech.status !== 'unsupported',
    start: (spokenAfter) => {
      setText(spokenAfter)
      speech.toggle(spokenAfter)
    },
    listening,
    error: speech.error,
    text,
    onSend: (t) => {
      void send(t)
      setText('')
    },
  })

  // The booking list refreshes as soon as MATE saves a change or a cancellation.
  useEffect(() => {
    if (step === 'handoff_complete' || step === 'booking_cancelled') onBookingChanged()
  }, [step, view?.turn, onBookingChanged])

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    endRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'end' })
  }, [view?.turn, busy])

  useEffect(() => inputRef.current?.focus(), [])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const t = text.trim()
    if (!t || busy) return
    speech.cancel()
    void send(t)
    setText('')
  }

  const messages = view?.messages ?? []
  const finished = step === 'handoff_complete' || step === 'booking_cancelled'

  return (
    <aside className="mate-panel" aria-label="Change your booking with MATE">
      <header className="mate-panel__head">
        <div>
          <p className="mate-feedback__who">
            <span aria-hidden="true" className="orbit-dot" /> MATE
          </p>
          <h2>{view?.amending ? `Booking ${view.amending.reference}` : 'Your booking'}</h2>
        </div>
        <button type="button" className="mate-panel__close" onClick={onClose} aria-label="Close MATE">
          <X size={20} aria-hidden="true" />
        </button>
      </header>

      <div className="mate-panel__body" aria-live="polite" aria-busy={busy}>
        {messages.map((m, i) => (
          <p key={`${m.at}-${i}`} className={`mate-bubble mate-bubble--${m.role}`}>
            {m.text}
          </p>
        ))}
        {busy && pendingText && <p className="mate-bubble mate-bubble--customer">{pendingText}</p>}
        {busy && <p className="mate-bubble mate-bubble--assistant mate-bubble--thinking">MATE is checking…</p>}
        {error && (
          <div className="idea-cloud__error" role="alert">
            <p>{error}</p>
            {retry && (
              <button type="button" onClick={() => void retry()} disabled={busy}>
                Try again
              </button>
            )}
          </div>
        )}
        {view && (
          <JourneySteps
            view={view}
            busy={busy}
            hideReply
            onSend={(t) => void send(t)}
            onPatch={(p) => void patchTrip(p)}
            onSelect={select}
            onConfirm={() => void handoff()}
            onConfirmCancel={() => void confirmCancel()}
          />
        )}
        <div ref={endRef} />
      </div>

      {finished ? (
        <div className="mate-panel__done">
          <button type="button" className="journey-button" onClick={onClose}>
            Back to my bookings
          </button>
        </div>
      ) : (
        <form className="mate-composer" onSubmit={submit}>
          <button
            type="button"
            className={`mate-composer__mic${listening ? ' is-listening' : ''}`}
            onClick={() => speech.toggle(text)}
            disabled={busy || speech.status === 'unsupported'}
            aria-pressed={listening}
            aria-label={listening ? 'Stop listening' : 'Speak to MATE'}
            title={speech.status === 'unsupported' ? 'Voice not supported in this browser' : undefined}
          >
            <Mic size={18} aria-hidden="true" />
          </button>
          <label htmlFor="mate-input" className="sr-only">
            Tell MATE what to change
          </label>
          <input
            id="mate-input"
            ref={inputRef}
            autoComplete="off"
            enterKeyHint="send"
            placeholder={listening ? 'Listening…' : 'e.g. "Move it to Saturday 9am"'}
            value={text}
            onChange={(e) => {
              speech.cancel()
              setText(e.target.value)
            }}
          />
          <button type="submit" className="mate-composer__send" disabled={busy || !text.trim()} aria-label="Send to MATE">
            <ArrowUp size={18} aria-hidden="true" />
          </button>
        </form>
      )}
      {speech.error && <p className="mate-panel__speech" role="status">{speech.error}</p>}
    </aside>
  )
}
