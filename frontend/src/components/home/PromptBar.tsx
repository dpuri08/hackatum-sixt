import clsx from 'clsx'
import { ArrowUp, Mic } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition'

type PromptBarProps = {
  onSend: (text: string) => void
  busy: boolean
}

export function PromptBar({ onSend, busy }: PromptBarProps) {
  const [text, setText] = useState('')
  const [showFocus, setShowFocus] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const speech = useSpeechRecognition(setText)
  const listening = speech.status === 'listening'
  const unsupported = speech.status === 'unsupported'
  const hasText = text.trim().length > 0

  useEffect(() => {
    if (window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches) {
      inputRef.current?.focus({ preventScroll: true })
    }
  }, [])

  return (
    <div className="orbit-enter orbit-prompt-area">
      <form
        role="search"
        aria-label="Plan your trip"
        className={clsx('orbit-prompt', showFocus && 'orbit-prompt-interactive')}
        onFocus={(event) => {
          if (event.relatedTarget) setShowFocus(true)
        }}
        onBlur={() => setShowFocus(true)}
        onPointerDown={() => setShowFocus(true)}
        onKeyDown={(event) => {
          setShowFocus(true)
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
        }}
      >
        <button
          type="button"
          aria-disabled={unsupported}
          aria-pressed={listening}
          aria-describedby={unsupported ? 'voice-unavailable' : undefined}
          title={unsupported ? 'Voice not supported in this browser' : undefined}
          onClick={() => speech.toggle(text)}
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
          placeholder="Describe your trip..."
          className="orbit-input min-w-0 flex-1 bg-transparent"
          value={text}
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
    </div>
  )
}
