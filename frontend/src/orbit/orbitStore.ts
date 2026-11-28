import { create } from 'zustand'

export type OrbitMood = 'neutral' | 'airport' | 'ski'

interface OrbitState {
  mood: OrbitMood
  /** Someone is typing in the prompt field. */
  typing: boolean
  /** The Speak button is listening. */
  speaking: boolean
  /** Incremented on every confirm gesture (chip click, send): fires a one-shot burst. */
  pulse: number
  setMood: (mood: OrbitMood) => void
  setTyping: (typing: boolean) => void
  setSpeaking: (speaking: boolean) => void
  fire: () => void
}

/**
 * Shared "state of the scene". OrbitScene reads it with getState() inside its
 * animation loop, so changing it never re-renders React.
 * You can also drive it by hand from any component, e.g. useOrbitStore.getState().setMood('ski').
 */
export const useOrbitStore = create<OrbitState>()((set) => ({
  mood: 'neutral',
  typing: false,
  speaking: false,
  pulse: 0,
  setMood: (mood) => set({ mood }),
  setTyping: (typing) => set({ typing }),
  setSpeaking: (speaking) => set({ speaking }),
  fire: () => set((s) => ({ pulse: s.pulse + 1 })),
}))
