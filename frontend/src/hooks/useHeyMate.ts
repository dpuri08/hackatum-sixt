import { useEffect, useRef } from 'react'
import { useWake } from '../store/wake'

type Options = {
  /** False while this input can't take a message (e.g. MATE is still answering): the wake is ignored. */
  ready: boolean
  /** Start this input's microphone, with the words already said after "Hey MATE". */
  start: (spokenAfter: string) => void
  listening: boolean
  error: string
  text: string
  /** Hands-free: send what was said as soon as the customer stops talking. */
  onSend: (text: string) => void
}

/** Makes an input respond to "Hey MATE": start the microphone, then send when the customer stops talking. */
export function useHeyMate({ ready, start, listening, error, text, onSend }: Options) {
  const wakeId = useWake((s) => s.wakeId)
  const seen = useRef(wakeId)
  const handsFree = useRef(false)
  const heardVoice = useRef(false)

  useEffect(() => {
    if (wakeId === seen.current) return
    seen.current = wakeId
    if (!ready) return // not claimed: the listener resumes on its own
    useWake.getState().claim()
    handsFree.current = true
    heardVoice.current = false
    start(useWake.getState().spokenAfter)
  }, [wakeId, ready, start])

  useEffect(() => {
    if (!handsFree.current) return
    if (listening) {
      heardVoice.current = true
      return
    }
    if (error) {
      handsFree.current = false
      useWake.getState().release()
      return
    }
    if (!heardVoice.current) return // the microphone hasn't started yet
    handsFree.current = false
    useWake.getState().release()
    if (text.trim()) onSend(text.trim())
  }, [listening, error, text, onSend])
}
