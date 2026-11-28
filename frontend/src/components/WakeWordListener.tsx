import { useEffect } from 'react'
import { matchWakePhrase, useWake } from '../store/wake'

type Recognition = {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  abort(): void
}
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }

const recognitionClass = () => {
  const w = window as SpeechWindow
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

/** If no page takes over within this time (e.g. no MATE input on screen), go back to listening. */
const CLAIM_TIMEOUT_MS = 1500

/**
 * Listens for "Hey MATE" while the customer has switched it on and the tab is visible. Pauses while a page's
 * microphone is dictating, because browsers handle one recognition at a time.
 */
export function WakeWordListener() {
  const { enabled, status, claimed, setStatus, setEnabled, heard, release } = useWake()

  useEffect(() => {
    if (enabled && !recognitionClass()) setStatus('unsupported')
  }, [enabled, setStatus])

  // A wake that no page handles (no MATE input on this screen) shouldn't stop listening for good.
  useEffect(() => {
    if (status !== 'handling' || claimed) return
    const timer = window.setTimeout(release, CLAIM_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [status, claimed, release])

  useEffect(() => {
    const Recognition = recognitionClass()
    if (!enabled || status !== 'waiting' || !Recognition) return

    let stopped = false
    let current: Recognition | null = null
    let restartTimer: number | undefined

    const listen = () => {
      if (stopped || document.hidden) return
      const r = new Recognition()
      current = r
      r.lang = 'en-US'
      r.continuous = true
      r.interimResults = true
      let after: string | null = null
      r.onresult = ({ results }) => {
        const transcript = Array.from(results, (x) => x[0]?.transcript ?? '').join(' ')
        const found = matchWakePhrase(transcript)
        if (found !== null) {
          after = found
          r.abort() // onend hands over once this recognition has fully stopped
        }
      }
      r.onerror = ({ error }) => {
        if (error === 'not-allowed' || error === 'service-not-allowed') {
          stopped = true
          setEnabled(false)
          setStatus('blocked')
        }
      }
      r.onend = () => {
        if (current !== r) return
        current = null
        if (after !== null) {
          stopped = true
          heard(after)
          return
        }
        // Browsers end continuous recognition after silence or a minute: keep listening.
        restartTimer = window.setTimeout(listen, 300)
      }
      try {
        r.start()
      } catch {
        restartTimer = window.setTimeout(listen, 1000)
      }
    }

    const onVisibility = () => {
      if (document.hidden) {
        current?.abort()
      } else if (!current) {
        listen()
      }
    }

    listen()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stopped = true
      window.clearTimeout(restartTimer)
      document.removeEventListener('visibilitychange', onVisibility)
      const r = current
      current = null
      r?.abort()
    }
  }, [enabled, status, heard, setEnabled, setStatus])

  return null
}
