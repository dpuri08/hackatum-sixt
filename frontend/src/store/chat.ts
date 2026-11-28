import { create } from 'zustand'
import { ApiError, api, type ConversationView, type TripPatch } from '../lib/api'

export type ChatState = {
  /** The latest response from the backend. The UI renders from this alone. */
  view: ConversationView | null
  /** The last thing the customer typed or said, shown while the backend answers. */
  pendingText: string
  busy: boolean
  error: string
  /** Repeats the action that failed. */
  retry: (() => Promise<void>) | null
  send: (text: string) => Promise<void>
  patchTrip: (patch: TripPatch) => Promise<void>
  select: (offerId: string) => Promise<void>
  handoff: () => Promise<void>
  /** Amend mode: confirm the cancellation MATE asked about. */
  confirmCancel: () => Promise<void>
  /** Open a MATE conversation about a stored booking (the only way to change or cancel it). */
  changeBooking: (reference: string) => Promise<void>
  reset: () => Promise<void>
}

const message = (err: unknown) =>
  err instanceof ApiError || err instanceof Error ? err.message : 'Something went wrong. Please try again.'

/** One MATE conversation. The home page and the bookings page each have their own. */
const createChatStore = () =>
  create<ChatState>((set, get) => {
    /** Run one backend call; on failure keep the previous view so nothing is lost. */
    const run = async (action: () => Promise<ConversationView>, pendingText = '') => {
      if (get().busy) return
      set({ busy: true, error: '', retry: null, pendingText })
      try {
        set({ view: await action(), pendingText: '' })
      } catch (err) {
        set({ error: message(err), retry: () => run(action, pendingText) })
      } finally {
        set({ busy: false })
      }
    }

    const id = () => get().view?.conversation_id

    return {
      view: null,
      pendingText: '',
      busy: false,
      error: '',
      retry: null,

      send: (text) =>
        run(async () => {
          const current = id()
          if (!current) return api.start(text)
          try {
            return await api.message(current, text)
          } catch (err) {
            // Booking conversations expire after a while: start a fresh one with the same words.
            const amend = get().view?.mode === 'amend'
            if (!amend && err instanceof ApiError && err.code === 'conversation_not_found') return api.start(text)
            throw err
          }
        }, text),

      patchTrip: (patch) => {
        const current = id()
        return current ? run(() => api.patchTrip(current, patch)) : Promise.resolve()
      },

      select: (offerId) => {
        const current = id()
        return current ? run(() => api.select(current, offerId)) : Promise.resolve()
      },

      handoff: () => {
        const current = id()
        const quote = get().view?.quote
        return current && quote ? run(() => api.handoff(current, quote.quote_id)) : Promise.resolve()
      },

      confirmCancel: () => {
        const current = id()
        return current ? run(() => api.confirmCancel(current)) : Promise.resolve()
      },

      changeBooking: async (reference) => {
        await get().reset()
        await run(() => api.changeBooking(reference))
      },

      reset: async () => {
        if (get().busy) return
        const current = id()
        set({ view: null, pendingText: '', error: '', retry: null })
        if (current) await api.remove(current).catch(() => undefined) // forgetting is best effort
      },
    }
  })

/** The home page conversation: planning and booking a trip. */
export const useChat = createChatStore()

/** The bookings page conversation: changing or cancelling a stored booking with MATE. */
export const useMateChat = createChatStore()
