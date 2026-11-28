import { create } from 'zustand'
import { api, type Booking } from '../lib/api'

type BookingsState = {
  bookings: Booking[]
  demoTools: boolean
  loaded: boolean
  error: string
  load: () => Promise<void>
  /** MATE's "How was your trip?" answer. */
  sendFeedback: (reference: string, rating: number, comment?: string) => Promise<void>
  /** Demo only: finish the trip now so MATE asks how it went. */
  endTripDemo: (reference: string) => Promise<void>
}

const replace = (list: Booking[], updated: Booking) => list.map((b) => (b.reference === updated.reference ? updated : b))

/** This browser's bookings made through MATE. Shared by the header badge, the home page and the bookings page. */
export const useBookings = create<BookingsState>((set, get) => ({
  bookings: [],
  demoTools: false,
  loaded: false,
  error: '',

  load: async () => {
    try {
      const data = await api.bookings()
      set({ bookings: data.bookings, demoTools: data.demo_tools, loaded: true, error: '' })
    } catch (err) {
      set({ loaded: true, error: err instanceof Error ? err.message : 'Could not load your bookings.' })
    }
  },

  sendFeedback: async (reference, rating, comment) => {
    const updated = await api.tripFeedback(reference, rating, comment)
    set({ bookings: replace(get().bookings, updated) })
  },

  endTripDemo: async (reference) => {
    const updated = await api.demoEndTrip(reference)
    set({ bookings: replace(get().bookings, updated) })
  },
}))
