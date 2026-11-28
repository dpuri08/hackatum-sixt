import { useEffect, useRef, useState } from 'react'
import { useWake } from '../store/wake'

type SpeechResults = ArrayLike<ArrayLike<{ transcript: string }>>

type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onstart: (() => void) | null
  onresult: ((event: { results: SpeechResults }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition
  webkitSpeechRecognition?: new () => Recognition
}

function getRecognition() {
  const browser = window as SpeechWindow
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition
}

export function useSpeechRecognition(onTranscript: (text: string) => void) {
  const active = useRef<Recognition | null>(null)
  const [status, setStatus] = useState<'idle' | 'listening' | 'unsupported'>(
    () => getRecognition() ? 'idle' : 'unsupported',
  )
  const [error, setError] = useState('')
  const pausedWake = useRef(false)
  const startTimer = useRef<number | undefined>(undefined)

  // Give "Hey MATE" listening back once this microphone stops (only if this hook paused it).
  const resumeWake = () => {
    if (!pausedWake.current) return
    pausedWake.current = false
    useWake.getState().release()
  }

  useEffect(() => () => {
    window.clearTimeout(startTimer.current)
    const recognition = active.current
    active.current = null
    recognition?.abort()
    resumeWake()
  }, [])

  function cancel() {
    const recognition = active.current
    active.current = null
    if (recognition) {
      recognition.abort()
      setStatus('idle')
    }
    window.clearTimeout(startTimer.current)
    resumeWake()
    setError('')
  }

  function toggle(draft: string) {
    if (active.current) {
      active.current.stop()
      return
    }

    const SpeechRecognition = getRecognition()
    if (!SpeechRecognition) return
    // Started by hand while "Hey MATE" listening runs: pause it first (one recognition at a time).
    if (useWake.getState().status === 'waiting') {
      useWake.getState().pause()
      pausedWake.current = true
      window.clearTimeout(startTimer.current)
      startTimer.current = window.setTimeout(() => begin(SpeechRecognition, draft), 300)
      return
    }
    begin(SpeechRecognition, draft)
  }

  function begin(SpeechRecognition: new () => Recognition, draft: string) {
    const recognition = new SpeechRecognition()
    active.current = recognition
    recognition.lang = navigator.language
    recognition.interimResults = true
    recognition.continuous = false
    const prefix = draft.trimEnd()
    recognition.onstart = () => {
      if (active.current === recognition) setStatus('listening')
    }
    recognition.onresult = ({ results }) => {
      if (active.current !== recognition) return
      const transcript = Array.from(results, (result) => result[0]?.transcript.trim())
        .filter(Boolean)
        .join(' ')
      onTranscript([prefix, transcript].filter(Boolean).join(' '))
    }
    recognition.onend = () => {
      if (active.current !== recognition) return
      active.current = null
      setStatus('idle')
      resumeWake()
    }
    recognition.onerror = (event) => {
      if (active.current !== recognition) return
      active.current = null
      setStatus('idle')
      resumeWake()
      if (event.error === 'aborted') return
      setError(event.error === 'not-allowed'
        ? 'Allow microphone access to use voice, or type your trip.'
        : 'Voice input stopped. Try again or type your trip.')
    }

    try {
      setError('')
      recognition.start()
    } catch {
      active.current = null
      setStatus('idle')
      resumeWake()
      setError('Could not start the microphone. Try again or type your trip.')
    }
  }

  return { status, error, toggle, cancel }
}
