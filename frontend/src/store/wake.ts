import { create } from 'zustand'

const KEY = 'mate-wake-word'

export type WakeStatus = 'off' | 'waiting' | 'handling' | 'unsupported' | 'blocked'

type WakeState = {
  /** The customer switched "Hey MATE" on (opt-in, remembered in this browser). */
  enabled: boolean
  status: WakeStatus
  /** Increases each time "Hey MATE" is heard. Pages with a MATE input react to it. */
  wakeId: number
  /** Words said right after "Hey MATE" in the same breath, e.g. "I need a car on Saturday". */
  spokenAfter: string
  /** A page took over (its microphone is now dictating), so the wake-word listener stays paused. */
  claimed: boolean
  setEnabled: (on: boolean) => void
  setStatus: (status: WakeStatus) => void
  heard: (spokenAfter: string) => void
  claim: () => void
  /** The page finished dictating: listen for "Hey MATE" again. */
  release: () => void
}

const stored = () => {
  try {
    return localStorage.getItem(KEY) === 'on'
  } catch {
    return false
  }
}

export const useWake = create<WakeState>((set) => ({
  enabled: stored(),
  status: stored() ? 'waiting' : 'off',
  wakeId: 0,
  spokenAfter: '',
  claimed: false,
  setEnabled: (on) => {
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off')
    } catch {
      // private mode: the switch just won't be remembered
    }
    set({ enabled: on, status: on ? 'waiting' : 'off', claimed: false })
  },
  setStatus: (status) => set({ status }),
  heard: (spokenAfter) => set((s) => ({ wakeId: s.wakeId + 1, spokenAfter, status: 'handling', claimed: false })),
  claim: () => set({ claimed: true }),
  release: () => set((s) => ({ claimed: false, status: s.enabled ? 'waiting' : 'off' })),
}))

/** "Hey MATE" and the ways speech recognition tends to hear it. Returns what came after, or null. */
export function matchWakePhrase(transcript: string): string | null {
  // Keep the original capitals ("Munich Airport") in what follows; match case-insensitively.
  const text = transcript.replace(/[^\p{L}\p{N}\s':.]/gu, ' ').replace(/\s+/g, ' ').trim()
  const m = text.match(/\b(?:hey|hi|hello|ok|okay|hej)\s+(?:mate|mates|matey|mait|made|maid|mayte|meyt)\b[\s:.]*(.*)$/i)
  return m ? m[1].trim() : null
}
