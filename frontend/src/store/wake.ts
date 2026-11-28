import { create } from 'zustand'

/**
 * waiting: listening for "Hey MATE" · handling: a MATE microphone is dictating (wake listener paused)
 * blocked: microphone permission refused · unsupported: no speech recognition in this browser
 */
export type WakeStatus = 'waiting' | 'handling' | 'unsupported' | 'blocked'

type WakeState = {
  status: WakeStatus
  /** Increases each time "Hey MATE" is heard. Pages with a MATE input react to it. */
  wakeId: number
  /** Words said right after "Hey MATE" in the same breath, e.g. "I need a car on Saturday". */
  spokenAfter: string
  /** A page took over (its microphone is now dictating), so the wake-word listener stays paused. */
  claimed: boolean
  setStatus: (status: WakeStatus) => void
  heard: (spokenAfter: string) => void
  claim: () => void
  /** Pause the wake listener because a microphone was started by hand (Speak button). */
  pause: () => void
  /** Dictation finished: listen for "Hey MATE" again. */
  release: () => void
}

export const useWake = create<WakeState>((set) => ({
  status: 'waiting',
  wakeId: 0,
  spokenAfter: '',
  claimed: false,
  setStatus: (status) => set({ status }),
  heard: (spokenAfter) => set((s) => ({ wakeId: s.wakeId + 1, spokenAfter, status: 'handling', claimed: false })),
  claim: () => set({ claimed: true }),
  pause: () => set((s) => (s.status === 'waiting' ? { status: 'handling', claimed: true } : {})),
  release: () => set((s) => ({ claimed: false, status: s.status === 'handling' ? 'waiting' : s.status })),
}))

/** "Hey MATE" and the ways speech recognition tends to hear it. Returns what came after, or null. */
export function matchWakePhrase(transcript: string): string | null {
  // Keep the original capitals ("Munich Airport") in what follows; match case-insensitively.
  const text = transcript.replace(/[^\p{L}\p{N}\s':.]/gu, ' ').replace(/\s+/g, ' ').trim()
  const m = text.match(/\b(?:hey|hi|hello|ok|okay|hej)\s+(?:mate|mates|matey|mait|made|maid|mayte|meyt)\b[\s:.]*(.*)$/i)
  return m ? m[1].trim() : null
}
