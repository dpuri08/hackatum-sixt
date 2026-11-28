// Client for the conversational booking API (/api/v1, contract in docs/API.md).
// /api is proxied to localhost:8000 by Vite in dev.
import { customerId } from './customer'

export type Money = { amount: number; currency: string }

export type LocationRef = { id: string; name: string; kind: string; address: string | null; source: string }

export type FieldStatus = 'known' | 'inferred' | 'missing' | 'needs_choice' | 'invalid' | 'not_provided'

export type TripField = {
  value: unknown
  display: string | null
  status: FieldStatus
  source: 'customer' | 'inferred' | 'default' | null
  required: boolean
  options: LocationRef[]
  issue: string | null
}

export type FieldInput = {
  field: string
  label: string
  input: 'choice' | 'location' | 'datetime' | 'number' | 'money' | 'text'
  options: { value: string; label: string }[]
  value: unknown
  hint: string | null
}

export type Suggestion = {
  id: string
  label: string
  patch: TripPatch | null
  field: string | null
  /** Send this as the customer's message (amend-mode shortcuts such as "Cancel my booking"). */
  message?: string | null
}

export type StepType =
  | 'describe_trip'
  | 'ask_question'
  | 'collect_fields'
  | 'show_options'
  | 'no_results'
  | 'review_quote'
  | 'handoff_complete'
  | 'confirm_cancel'
  | 'booking_cancelled'

export type NextStep = {
  type: StepType
  expects: 'message' | 'fields' | 'offer_selection' | 'handoff_confirmation' | 'cancel_confirmation' | 'none'
  question: string | null
  fields: FieldInput[]
  suggestions: Suggestion[]
}

export type VehicleOffer = {
  offer_id: string
  name: string
  category: string
  seats: number
  bags: number
  transmission: string
  electric: boolean
  features: string[]
  image_url: string | null
  price_total: Money
  price_per_day: Money | null
  source: string
  is_sample: boolean
}

export type Recommendation = {
  rank: number
  offer: VehicleOffer
  tags: ('best_match' | 'lowest_price' | 'most_luggage_space' | 'your_car')[]
  reasons: { code: string; text: string }[]
  within_budget: boolean | null
}

export type WeatherDay = {
  date: string
  available: boolean
  summary: string | null
  temp_min_c: number | null
  temp_max_c: number | null
  snow_or_ice_risk: boolean
  confidence: 'high' | 'medium' | 'low' | null
}

export type WeatherReport = { place: string; days: WeatherDay[]; source: string; is_sample: boolean; note: string | null }

export type Quote = {
  quote_id: string
  offer_id: string
  vehicle_name: string
  pickup_location: LocationRef
  return_location: LocationRef
  pickup_at: string
  return_at: string
  rental_days: number
  lines: { label: string; amount: Money }[]
  total: Money
  source: string
  is_sample: boolean
  expires_at: string | null
  note: string | null
}

export type BookingHandoff = {
  reference: string
  status: string
  checkout_url: string | null
  is_sample: boolean
  live_booking_created: boolean
  payment_taken: boolean
  message: string
}

export type TranscriptMessage = { role: 'customer' | 'assistant'; text: string; at: string }

export type ConversationView = {
  conversation_id: string
  status: 'collecting' | 'options' | 'review' | 'handed_off' | 'amending' | 'cancelled'
  turn: number
  reply: { text: string; at: string } | null
  next_step: NextStep
  trip: Record<string, TripField>
  missing: { field: string; label: string; reason: string }[]
  follow_ups: { asked: number; limit: number; remaining: number }
  recommendations: Recommendation[]
  weather: WeatherReport | null
  quote: Quote | null
  booking: BookingHandoff | null
  changes: { field: string; kind: 'added' | 'corrected'; old: string | null; new: string | null }[]
  data_sources: Record<string, string>
  notices: string[]
  messages: TranscriptMessage[]
  /** "amend" while MATE is changing a stored booking. */
  mode: 'book' | 'amend'
  amending: AmendContext | null
}

/** The booking being changed, as it was when the change started. */
export type AmendContext = {
  reference: string
  vehicle_name: string
  pickup_location: LocationRef
  return_location: LocationRef
  pickup_at: string
  return_at: string
  total: Money
  change_deadline: string
}

export type Booking = {
  reference: string
  status: 'confirmed' | 'cancelled'
  phase: 'upcoming' | 'in_progress' | 'completed' | 'cancelled'
  created_at: string
  updated_at: string
  vehicle: { name: string; category: string; image_url: string | null; seats: number; bags: number; transmission: string; electric: boolean }
  pickup_location: LocationRef
  return_location: LocationRef
  pickup_at: string
  return_at: string
  rental_days: number
  total: Money
  lines: { label: string; amount: Money }[]
  is_sample: boolean
  history: { at: string; kind: string; summary: string }[]
  feedback: { rating: number; comment: string | null; at: string } | null
  can_change: boolean
  change_deadline: string
  change_blocked_reason: string | null
  feedback_due: boolean
}

export type BookingList = { bookings: Booking[]; demo_tools: boolean }

/** Send only the keys that change. Locations take an `id` from options or free `text`. */
export type TripPatch = {
  pickup_location?: { id?: string; text?: string } | null
  return_location?: { id?: string; text?: string } | null
  pickup_at?: string | null
  return_at?: string | null
  passengers?: number | null
  luggage?: number | null
  budget?: Money | null
}

export class ApiError extends Error {
  code: string
  status: number

  constructor(code: string, message: string, status: number) {
    super(message)
    this.code = code
    this.status = status
  }
}

const BASE = '/api/v1/conversations'

async function request(path: string, method: string, body?: unknown): Promise<Response> {
  let res: Response
  try {
    res = await fetch(path, {
      method,
      headers: {
        'X-Customer-Id': customerId(),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError('network', 'Could not reach MATE. Check your connection and try again.', 0)
  }
  if (res.ok) return res
  const data = await res.json().catch(() => null)
  const err = data?.error
  if (err?.code) throw new ApiError(err.code, err.message, res.status)
  throw new ApiError('http_error', `Request failed (${res.status}). Please try again.`, res.status)
}

async function view(path: string, method: string, body?: unknown): Promise<ConversationView> {
  return (await request(path, method, body)).json()
}

async function json<T>(path: string, method: string, body?: unknown): Promise<T> {
  return (await request(path, method, body)).json()
}

export const api = {
  start: (message?: string, locale = 'en') => view(BASE, 'POST', { message, locale }),
  get: (id: string) => view(`${BASE}/${id}`, 'GET'),
  message: (id: string, text: string) => view(`${BASE}/${id}/messages`, 'POST', { text }),
  patchTrip: (id: string, patch: TripPatch) => view(`${BASE}/${id}/trip`, 'PATCH', patch),
  select: (id: string, offerId: string) => view(`${BASE}/${id}/selection`, 'POST', { offer_id: offerId }),
  handoff: (id: string, quoteId: string) => view(`${BASE}/${id}/handoff`, 'POST', { quote_id: quoteId, confirm: true }),
  confirmCancel: (id: string) => view(`${BASE}/${id}/cancellation`, 'POST', { confirm: true }),
  /** Start a MATE conversation about a stored booking: the only way to change or cancel it. */
  changeBooking: (reference: string) => view(`/api/v1/bookings/${reference}/conversations`, 'POST'),
  bookings: () => json<BookingList>('/api/v1/bookings', 'GET'),
  tripFeedback: (reference: string, rating: number, comment?: string) =>
    json<Booking>(`/api/v1/bookings/${reference}/feedback`, 'POST', { rating, comment }),
  demoEndTrip: (reference: string) => json<Booking>(`/api/v1/bookings/${reference}/demo/end-trip`, 'POST'),
  remove: async (id: string) => {
    await request(`${BASE}/${id}`, 'DELETE')
  },
}
