# Conversational booking API (v1)

Base path: `/api/v1`. JSON in, JSON out. In development the Vite dev server proxies `/api` to the backend on `:8000`.

Every endpoint that changes or reads a conversation returns the same **`ConversationView`**, so the UI can always render from the latest response. The UI never needs to work out what happens next: it switches on `next_step.type`.

Voice input is handled in the frontend (speech-to-text): send the transcript as a normal message.

## Endpoints

| Method & path | Body | Use |
|---|---|---|
| `POST /conversations` | `{ "message"?: string, "locale"?: "en" }` | Start. With `message`, the first customer message is processed right away. Returns `201`. |
| `GET /conversations/{id}` | – | Current state, for example after a page reload. |
| `POST /conversations/{id}/messages` | `{ "text": string }` | A customer message (typed or transcribed voice). |
| `PATCH /conversations/{id}/trip` | `TripPatch` | Direct edits from the UI: inline fields, chips, suggestion patches. Never counts as a follow-up question. |
| `POST /conversations/{id}/selection` | `{ "offer_id": string }` | Choose one of the shown recommendations, which returns a quote to review. |
| `POST /conversations/{id}/handoff` | `{ "quote_id": string, "confirm": true }` | Hand the reviewed quote to checkout. `confirm` must be `true`, sent only after an explicit customer action. |
| `DELETE /conversations/{id}` | – | Forget the conversation. Returns `204`. |

Customers can also select and confirm in words ("I'll take the second one", "yes, continue"). The message endpoint handles both.

### `TripPatch`

Send only the keys that change. `null` clears an optional detail (`return_location: null` means "same as pickup").

```json
{
  "pickup_location": { "id": "munich-airport" },
  "return_location": { "text": "Berlin Airport" },
  "pickup_at": "2026-12-11T09:00:00",
  "return_at": "2026-12-14T18:00:00",
  "passengers": 4,
  "luggage": 3,
  "budget": { "amount": 300, "currency": "EUR" },
  "preferences": { "transmission": "automatic", "electric": null, "size": "suv", "comfort": true },
  "destination": "Garmisch-Partenkirchen",
  "driving_conditions": ["mountains"]
}
```

Locations take either an `id` (from `options` or `next_step.fields[].options`) or free `text` to look up. Times are local to the pickup location.

## The conversation rules the backend enforces

- **At most 2 follow-up questions** before cars are shown. The customer's first message doesn't count; `follow_ups.asked` counts the questions.
- Questions only ask for what a search needs: the **pickup location** and the **pickup and return date and time**. Related details are asked together. Optional preferences are never asked for.
- When those details are complete, the backend **searches immediately**, with no confirmation turn in between.
- If something required is still missing after 2 questions, `next_step.type` is `collect_fields`. Show `next_step.fields` as inline inputs and send them with `PATCH /trip`. No further chat questions are asked.
- Customers can correct anything at any time, by message or `PATCH`. Changes appear in `changes`, and results are refreshed.

## `ConversationView`

| Field | Meaning |
|---|---|
| `conversation_id`, `turn` | Id, and a counter that increases with each customer action. |
| `status` | `collecting` · `options` · `review` · `handed_off` |
| `reply` | `{ text, at }`: the assistant's latest message, ready to show or speak. |
| `next_step` | What the UI should offer now (see below). |
| `trip` | Every detail, keyed by `pickup_location`, `return_location`, `pickup_at`, `return_at`, `passengers`, `luggage`, `budget`, `preferences`, `conditions`. Each has `{ value, display, status, source, required, options, issue }`. |
| `missing` | Required details still needed: `{ field, label, reason: missing \| needs_choice \| not_found \| invalid }`. |
| `follow_ups` | `{ asked, limit: 2, remaining }` |
| `recommendations` | Up to `MAX_RECOMMENDATIONS` (default 8), best match first: `{ rank, offer, tags, reasons, within_budget }`. Empty until a search ran. |
| `weather` | Daily forecast for the trip area, or `null`. Days without a forecast have `available: false`. |
| `quote` | The quote under review, or `null`. |
| `booking` | The handoff result, or `null`. Check `live_booking_created` and `payment_taken`. |
| `changes` | What this turn added or corrected: `{ field, kind: added \| corrected, old, new }`. |
| `data_sources` | Which implementation answered: `mock`, `sixt_stage`, …, and which language model. |
| `notices` | Human-readable disclaimers to show (sample data, no live booking). |
| `messages` | The full transcript: `{ role: customer \| assistant, text, at }`. |

**`trip.*.status`**: `known`; `inferred` (assumed by the backend, for example the time of day for "this weekend", or the return location matching pickup; show it so the customer can correct it); `missing`; `needs_choice` (see `options`); `invalid` (see `issue`: `pickup_in_past`, `return_before_pickup`); `not_provided` (optional and not mentioned). **`source`**: `customer` · `inferred` · `default`.

**`next_step`** = `{ type, expects, question, fields, suggestions }`

| `type` | `expects` | Render |
|---|---|---|
| `describe_trip` | `message` | Opening prompt, voice and text input. |
| `ask_question` | `message` | `question`. `fields` hold the same details as tappable inputs or choices. |
| `collect_fields` | `fields` | Inline inputs for `fields`, then `PATCH /trip`. |
| `show_options` | `offer_selection` | `recommendations`, then `POST /selection`. |
| `no_results` | `fields` | `suggestions`: send `patch` to `PATCH /trip`, or open the editor for `field`. |
| `review_quote` | `handoff_confirmation` | `quote` and `trip`, then `POST /handoff`. |
| `handoff_complete` | `none` | `booking` |

**Recommendation `offer`**: `{ offer_id, name, category, seats, bags, transmission, electric, features[], image_url, price_total{amount,currency}, price_per_day, source, is_sample }`. `features` holds only equipment the inventory service reports (for example `all_wheel_drive`, `winter_tyres`). **`tags`**: `best_match`, `lowest_price`, `most_luggage_space`. **`reasons`**: `{ code: seats|luggage|budget|transmission|electric|equipment|comfort, text }`, built only from service data.

## Example: the customer's opening request

`POST /api/v1/conversations`

```json
{ "message": "I need a car near Munich for four people, under €300, and we're driving into the mountains." }
```

`201` (abridged: `messages` and empty optional fields omitted)

```json
{
  "conversation_id": "a8fec33f1af44f989a4a30b66bdeb9a3",
  "status": "collecting",
  "turn": 1,
  "reply": {
    "text": "Got it: 4 travellers, up to €300, mountains. Which pickup works best: Munich Airport or Munich Central Station? And when do you need it, from pickup to return?",
    "at": "2026-11-28T04:16:57.306199"
  },
  "next_step": {
    "type": "ask_question",
    "expects": "message",
    "question": "Which pickup works best: Munich Airport or Munich Central Station? And when do you need it, from pickup to return?",
    "fields": [
      { "field": "pickup_location", "label": "Pickup location", "input": "choice",
        "options": [ { "value": "munich-airport", "label": "Munich Airport" },
                     { "value": "munich-central-station", "label": "Munich Central Station" } ],
        "value": null, "hint": null },
      { "field": "pickup_at", "label": "Pickup date and time", "input": "datetime", "options": [], "value": null, "hint": null },
      { "field": "return_at", "label": "Return date and time", "input": "datetime", "options": [], "value": null, "hint": null }
    ],
    "suggestions": []
  },
  "trip": {
    "pickup_location": { "value": null, "display": "Munich", "status": "needs_choice", "source": null, "required": true,
      "options": [ { "id": "munich-airport", "name": "Munich Airport", "kind": "airport", "address": null, "source": "mock" },
                   { "id": "munich-central-station", "name": "Munich Central Station", "kind": "station", "address": null, "source": "mock" } ],
      "issue": null },
    "return_location": { "value": null, "display": "Same as pickup", "status": "inferred", "source": "default", "required": false, "options": [], "issue": null },
    "pickup_at": { "value": null, "display": null, "status": "missing", "source": null, "required": true, "options": [], "issue": null },
    "return_at": { "value": null, "display": null, "status": "missing", "source": null, "required": true, "options": [], "issue": null },
    "passengers": { "value": 4, "display": "4 travellers", "status": "known", "source": "customer", "required": false, "options": [], "issue": null },
    "budget": { "value": { "amount": 300.0, "currency": "EUR" }, "display": "up to €300", "status": "known", "source": "customer", "required": false, "options": [], "issue": null },
    "conditions": { "value": { "destination": null, "driving_conditions": ["mountains"] }, "display": "mountains", "status": "known", "source": "customer", "required": false, "options": [], "issue": null }
  },
  "missing": [
    { "field": "pickup_location", "label": "Pickup location", "reason": "needs_choice" },
    { "field": "pickup_at", "label": "Pickup date and time", "reason": "missing" },
    { "field": "return_at", "label": "Return date and time", "reason": "missing" }
  ],
  "follow_ups": { "asked": 1, "limit": 2, "remaining": 1 },
  "recommendations": [],
  "weather": null,
  "quote": null,
  "booking": null,
  "changes": [
    { "field": "passengers", "kind": "added", "old": null, "new": "4 travellers" },
    { "field": "budget", "kind": "added", "old": null, "new": "up to €300" },
    { "field": "conditions", "kind": "added", "old": null, "new": "mountains" }
  ],
  "data_sources": { "locations": "mock", "inventory": "mock", "pricing": "mock", "weather": "mock", "booking": "mock", "language_model": "rules (no LLM key)" },
  "notices": [
    "Availability, vehicles and prices are sample data, not live SIXT information.",
    "Weather forecasts are sample data.",
    "Booking is a sample handoff: no reservation is created and no payment is taken."
  ]
}
```

## Example: the answer leads straight to options

`POST /api/v1/conversations/{id}/messages`

```json
{ "text": "Munich Airport, 11 Dec 9am to 14 Dec 6pm" }
```

`200` (abridged)

```json
{
  "status": "options",
  "turn": 2,
  "reply": { "text": "Here are 3 cars available at Munich Airport, Fri 11 Dec – Mon 14 Dec. No forecast is available yet for Fri 11 Dec. Prices and availability are sample data.", "at": "…" },
  "next_step": { "type": "show_options", "expects": "offer_selection", "question": null, "fields": [], "suggestions": [] },
  "follow_ups": { "asked": 1, "limit": 2, "remaining": 1 },
  "recommendations": [
    {
      "rank": 1,
      "offer": {
        "offer_id": "mock-skoda-octavia-estate-munich-airport",
        "name": "Škoda Octavia Estate", "category": "estate", "seats": 5, "bags": 4, "transmission": "automatic",
        "electric": false, "features": ["navigation", "winter_tyres"], "image_url": null,
        "price_total": { "amount": 286.0, "currency": "EUR" }, "price_per_day": { "amount": 71.5, "currency": "EUR" },
        "source": "mock", "is_sample": true
      },
      "tags": ["best_match", "most_luggage_space"],
      "reasons": [
        { "code": "seats", "text": "5 seats for your 4 travellers" },
        { "code": "luggage", "text": "Room for 4 bags" },
        { "code": "budget", "text": "€286 total, €14 under your budget" },
        { "code": "equipment", "text": "Winter tyres listed for this vehicle" }
      ],
      "within_budget": true
    }
  ],
  "weather": {
    "place": "the mountains near Munich Airport",
    "days": [ { "date": "2026-12-11", "available": false, "summary": null, "temp_min_c": null, "temp_max_c": null, "snow_or_ice_risk": false, "confidence": null } ],
    "source": "mock", "is_sample": true,
    "note": "Sample data for development, not live SIXT information. Forecasts change, especially more than 3 days out."
  },
  "changes": [
    { "field": "pickup_location", "kind": "added", "old": null, "new": "Munich Airport" },
    { "field": "pickup_at", "kind": "added", "old": null, "new": "Fri 11 Dec, 09:00" },
    { "field": "return_at", "kind": "added", "old": null, "new": "Mon 14 Dec, 18:00" }
  ]
}
```

## Example: follow-up limit reached

After two questions without the needed details, the next reply is not a question:

```json
{
  "reply": { "text": "To search, I still need the pickup location, pickup date and time and return date and time. You can add them below.", "at": "…" },
  "next_step": {
    "type": "collect_fields", "expects": "fields", "question": null,
    "fields": [
      { "field": "pickup_location", "label": "Pickup location", "input": "location", "options": [], "value": null, "hint": "Airport, station or city" },
      { "field": "pickup_at", "label": "Pickup date and time", "input": "datetime", "options": [], "value": null, "hint": null },
      { "field": "return_at", "label": "Return date and time", "input": "datetime", "options": [], "value": null, "hint": null }
    ],
    "suggestions": []
  },
  "follow_ups": { "asked": 2, "limit": 2, "remaining": 0 }
}
```

## Example: nothing fits

```json
{
  "status": "collecting",
  "reply": { "text": "No cars fit everything at Munich Central Station for Fri 11 Dec – Sun 13 Dec. You could raise budget to €140, try different dates.", "at": "…" },
  "next_step": {
    "type": "no_results", "expects": "fields", "question": null, "fields": [],
    "suggestions": [
      { "id": "raise_budget", "label": "Raise budget to €140", "patch": { "budget": { "amount": 140, "currency": "EUR" } }, "field": null },
      { "id": "change_dates", "label": "Try different dates", "patch": null, "field": "pickup_at" },
      { "id": "change_location", "label": "Try another pickup location", "patch": null, "field": "pickup_location" }
    ]
  }
}
```

## Example: select, then hand off

`POST /api/v1/conversations/{id}/selection` with `{ "offer_id": "mock-skoda-octavia-estate-munich-airport" }`

```json
{
  "status": "review",
  "reply": { "text": "Here's the quote for the Škoda Octavia Estate (or similar): €286 total for 4 days. This is a sample price. Review the details and continue to checkout when you're ready.", "at": "…" },
  "next_step": { "type": "review_quote", "expects": "handoff_confirmation", "question": null, "fields": [], "suggestions": [] },
  "quote": {
    "quote_id": "sample-quote-741227c313",
    "offer_id": "mock-skoda-octavia-estate-munich-airport",
    "vehicle_name": "Škoda Octavia Estate",
    "pickup_location": { "id": "munich-airport", "name": "Munich Airport", "kind": "airport", "address": null, "source": "mock" },
    "return_location": { "id": "munich-airport", "name": "Munich Airport", "kind": "airport", "address": null, "source": "mock" },
    "pickup_at": "2026-12-11T09:00:00",
    "return_at": "2026-12-14T18:00:00",
    "rental_days": 4,
    "lines": [
      { "label": "Vehicle, 4 days", "amount": { "amount": 256.0, "currency": "EUR" } },
      { "label": "Airport location fee", "amount": { "amount": 30.0, "currency": "EUR" } },
      { "label": "Basic protection (sample)", "amount": { "amount": 0.0, "currency": "EUR" } }
    ],
    "total": { "amount": 286.0, "currency": "EUR" },
    "source": "mock", "is_sample": true,
    "expires_at": "2026-11-28T04:46:57.310442",
    "note": "Sample data for development, not live SIXT information. Final price is set at checkout."
  }
}
```

`POST /api/v1/conversations/{id}/handoff` with `{ "quote_id": "sample-quote-741227c313", "confirm": true }`

```json
{
  "status": "handed_off",
  "reply": { "text": "Your trip is ready for checkout (reference SAMPLE-23BC04DD). This is a sample handoff: no reservation was made and nothing was charged.", "at": "…" },
  "next_step": { "type": "handoff_complete", "expects": "none", "question": null, "fields": [], "suggestions": [] },
  "booking": {
    "reference": "SAMPLE-23BC04DD", "status": "sample_handoff", "checkout_url": null, "is_sample": true,
    "live_booking_created": false, "payment_taken": false,
    "message": "Sample handoff only. No reservation was created and no payment was taken."
  }
}
```

## Bookings and changing them with MATE

Send `X-Customer-Id` (8-64 letters, digits or dashes; the frontend keeps a random one per browser) with
`POST /conversations` to save the booking at handoff, and with every `/bookings` call. There is no endpoint that
edits a booking directly: changes go through a MATE conversation.

| Method & path | Body | Use |
|---|---|---|
| `GET /bookings` | – | `{ bookings: BookingView[], demo_tools }`, this customer's bookings by pickup date. |
| `GET /bookings/{ref}` | – | One booking. |
| `POST /bookings/{ref}/conversations` | – | Start a MATE conversation about the booking (`mode: "amend"`). `409 changes_closed` once changes are no longer possible. |
| `POST /conversations/{id}/cancellation` | `{ "confirm": true }` | Confirms a cancellation MATE asked about (`next_step.type = confirm_cancel`). |
| `POST /bookings/{ref}/feedback` | `{ "rating": 1-5, "comment"? }` | The answer to MATE's "How was your trip?". `409 trip_not_finished` before the trip ends. |
| `POST /bookings/{ref}/demo/end-trip` | – | Demo only (`DEMO_TOOLS=true`): treat the trip as finished. |

**`BookingView`**: `reference, status (confirmed|cancelled), phase (upcoming|in_progress|completed|cancelled),
vehicle, pickup_location, return_location, pickup_at, return_at, rental_days, total, lines, is_sample, history[],
feedback, can_change, change_deadline, change_blocked_reason, feedback_due`.

**In amend mode** the usual `ConversationView` adds `mode: "amend"` and `amending` (the booking as it was:
`reference, vehicle_name, pickup/return location and time, total, change_deadline`).
- The opening `next_step` is `describe_trip` with `suggestions` that carry a `message` to send ("Cancel my booking").
- New dates or places re-check availability. If the booked car still fits, MATE goes straight to `review_quote`
  for it ("Your Fiat 500 is still available… New total €60.98, €4.01 less than before"). Otherwise, or after
  "I'd like a different car", it shows `show_options` with the booked car first, tagged `your_car`.
- `POST /handoff` (or "yes") saves the change; `next_step` becomes `handoff_complete`.
- "Cancel my booking" gives `confirm_cancel`; confirming gives `booking_cancelled`.

## Errors

Every error has the same shape:

```json
{ "error": { "code": "unknown_offer", "message": "That car isn't among the current options." } }
```

| Status | `code` |
|---|---|
| 404 | `conversation_not_found` (unknown or expired after `CONVERSATION_TTL_MINUTES`) |
| 400 | `customer_required`, `invalid_customer_id` |
| 404 | `booking_not_found` |
| 409 | `unknown_offer`, `quote_mismatch`, `changes_closed`, `nothing_to_cancel`, `trip_not_finished` |
| 422 | `confirmation_required`, `unknown_location`, or FastAPI request validation (`detail`) |
| 503 | `integration_unavailable` (an availability, pricing, location or booking service failed; nothing changed, so retry is safe) |

The interactive schema is at `/docs` (OpenAPI) while the backend runs.
