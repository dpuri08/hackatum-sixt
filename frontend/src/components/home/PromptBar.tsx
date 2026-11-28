import clsx from 'clsx'
import { ArrowUp, Mic } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useHeyMate } from '../../hooks/useHeyMate'
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition'
import { useWake } from '../../store/wake'

type PromptBarProps = {
  onSend: (text: string) => void
  onEngagementChange: (engaged: boolean) => void
  busy: boolean
  engaged: boolean
  onMicrophoneClick: (alreadyEngaged: boolean) => void
  before?: ReactNode
  children?: ReactNode
}

export function PromptBar({ onSend, onEngagementChange, busy, engaged, onMicrophoneClick, before, children }: PromptBarProps) {
  const [text, setText] = useState('')
  const [showFocus, setShowFocus] = useState(false)
  const [inputActive, setInputActive] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const microphoneEngagedRef = useRef<boolean | null>(null)
  const speech = useSpeechRecognition(setText)
  const listening = speech.status === 'listening'
  const unsupported = speech.status === 'unsupported'
  const hasText = text.trim().length > 0
  const wakeUnsupported = useWake((s) => s.status === 'unsupported')

  // "Hey MATE": same as pressing Speak, then send when the customer stops talking.
  useHeyMate({
    ready: !busy && !unsupported,
    start: (spokenAfter) => {
      setText(spokenAfter)
      setInputActive(true)
      setShowFocus(true)
      onMicrophoneClick(engaged)
      speech.toggle(spokenAfter)
    },
    listening,
    error: speech.error,
    text,
    onSend: (t) => {
      onSend(t)
      setText('')
    },
  })

  useEffect(() => {
    onEngagementChange(inputActive || listening)
  }, [inputActive, listening, onEngagementChange])

  useEffect(() => {
    if (window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches) {
      inputRef.current?.focus({ preventScroll: true })
    }
  }, [])

  return (
    <div className="orbit-enter orbit-prompt-area">
      {before}
      <form
        role="search"
        aria-label="Plan your trip"
        className={clsx('orbit-prompt', showFocus && 'orbit-prompt-interactive')}
        onFocusCapture={(event) => {
          if (event.relatedTarget) {
            setShowFocus(true)
            setInputActive(true)
          }
        }}
        onBlurCapture={(event) => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
            setShowFocus(false)
            setInputActive(false)
          }
        }}
        onPointerDownCapture={(event) => {
          if (event.target instanceof Element && event.target.closest('.orbit-speak')) {
            microphoneEngagedRef.current = engaged
          }
          if (event.target instanceof Element && event.target.closest('.orbit-input, .orbit-speak')) {
            setInputActive(true)
            setShowFocus(true)
          }
        }}
        onKeyDown={(event) => {
          setShowFocus(true)
          setInputActive(true)
          if (event.key === 'Escape') {
            speech.cancel()
            setText('')
            inputRef.current?.focus()
          }
        }}
        onSubmit={(event) => {
          event.preventDefault()
          if (!hasText || busy) return
          speech.cancel()
          onSend(text.trim())
          setText('')
        }}
      >
        <button
          type="button"
          disabled={busy}
          aria-disabled={unsupported}
          aria-pressed={listening}
          aria-describedby={unsupported ? 'voice-unavailable' : undefined}
          title={unsupported ? 'Voice not supported in this browser' : undefined}
          onClick={() => {
            const alreadyEngaged = microphoneEngagedRef.current ?? engaged
            microphoneEngagedRef.current = null
            setInputActive(true)
            setShowFocus(true)
            if (!unsupported) onMicrophoneClick(alreadyEngaged)
            speech.toggle(text)
          }}
          className={clsx('orbit-speak', listening && 'orbit-listening')}
        >
          <Mic size={22} strokeWidth={2.2} aria-hidden="true" />
          {listening ? 'Listening...' : 'Speak'}
        </button>
        {unsupported && <span id="voice-unavailable" className="sr-only">Voice not supported in this browser</span>}
        <label htmlFor="trip-prompt" className="sr-only">Describe your trip</label>
        <input
          ref={inputRef}
          id="trip-prompt"
          type="text"
          enterKeyHint="send"
          autoComplete="off"
          placeholder={wakeUnsupported ? 'Describe your trip...' : 'Say "Hey MATE" or type your trip...'}
          className="orbit-input min-w-0 flex-1 bg-transparent"
          value={text}
          onFocus={(event) => {
            if (event.relatedTarget) setInputActive(true)
          }}
          onChange={(event) => {
            speech.cancel()
            setText(event.target.value)
          }}
        />
        <button
          type="submit"
          aria-label="Send trip description"
          disabled={!hasText || busy}
          className={clsx('orbit-send', hasText && !busy && 'orbit-send-ready')}
        >
          <ArrowUp size={24} strokeWidth={2.4} aria-hidden="true" />
        </button>
      </form>
      {speech.error && <p role="status" className="mt-2 text-sm text-offwhite">{speech.error}</p>}
      {children}
    </div>
  )
}
