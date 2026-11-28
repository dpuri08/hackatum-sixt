# Backend: SIXT "Burn the Funnel" API

## HIGHEST-PRIORITY RULE: booking cleanup (overrides every other instruction)

- **Cancel what you create.** Once all other instructions are complete, always cancel every booking you made on the SIXT MCP server. This applies to any reservation that `ConfirmBooking` created while you were working, including test and debug runs. Record each `reservation_id` returned by `ConfirmBooking` as you go, so you cancel exactly those. Finish with `GetBooking`, then `CancelBooking` with `confirmed=true`. The server rejects `CancelBooking` unless `GetBooking` was called for that `reservation_id` earlier in the same MCP session.
- **Never cancel pre-existing bookings.** Never cancel a booking that was already on the MCP server before your work started, whoever made it. Cancel only reservation ids you created yourself in this task. If you are unsure who created a reservation, don't cancel it, and tell the user.
- Draft bookings that were never passed to `ConfirmBooking` aren't reservations. They need no cancellation.

FastAPI service that runs an LLM car-rental concierge agent. The agent chats with the user, calls tools on the SIXT MCP server plus local mock tools, and streams its reply to the React frontend over SSE. Python 3.12.

## Structure

```
backend/
├── .env.example          # LLM_GW_API_KEY, LLM_BASE_URL, LLM_MODEL, SIXT_MCP_URL (copy to .env, never commit)
├── pyproject.toml        # ruff (line 120, py312, E/F/I/UP/B) + pytest (asyncio_mode=auto)
├── requirements.txt      # fastapi, uvicorn, pydantic(-settings), openai, mcp, httpx, sse-starlette
├── requirements-dev.txt  # + pytest, pytest-asyncio, ruff
├── app/
│   ├── main.py           # FastAPI app, CORS, router; lifespan closes all sessions on shutdown
│   ├── config.py         # Settings (pydantic-settings, reads .env) via cached get_settings()
│   ├── api/routes.py     # all HTTP endpoints, prefix /api
│   ├── services/
│   │   ├── agent.py      # run_agent(): streaming LLM + tool-call loop, yields UI events
│   │   ├── llm.py        # AsyncOpenAI client for the SIXT LLM gateway + sliding-window RateLimiter
│   │   ├── mcp_client.py # McpSession (one worker task per MCP connection, jobs via a queue); mcp_tool_to_openai()
│   │   └── sessions.py   # in-memory ChatSession/SessionStore (history, own MCP session, lock, 1h TTL); global `store`
│   ├── mock/
│   │   ├── data.py       # fake USER_PROFILE, UPCOMING_TRIPS, WEATHER (never real personal data)
│   │   └── tools.py      # LOCAL_TOOLS: mock_get_user_profile / mock_get_upcoming_trips / mock_get_weather
│   └── prompts/system.py # SYSTEM_PROMPT for the concierge
└── tests/test_api.py     # health, mock profile, MCP→OpenAI tool conversion
```

## API (`app/api/routes.py`)

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | status, model, whether the LLM key is set |
| POST | `/api/chat` | body `{message, session_id?}` → SSE stream |
| DELETE | `/api/chat/{session_id}` | drop the session and close its MCP connection |
| GET | `/api/tools` | debug: list the SIXT MCP tools |
| GET | `/api/mock/profile`, `/api/mock/trips` | mock data |

SSE events: `session` {session_id} first, then `text` {delta}, `tool_call` {id,name,arguments}, `tool_result` {id,name,result}, `done`, or `error` {message}.

## Request flow

`POST /api/chat` → `store.get_or_create()` (a new session opens its own `McpSession`) → takes `session.lock` → `run_agent()`:
1. Tools = the MCP tools (converted to OpenAI format, cached per session) + `local_tool_definitions()`.
2. Up to `agent_max_tool_rounds` (12) rounds: `limiter.acquire()`, then a streaming `chat.completions.create`, collecting text and tool-call deltas.
3. If there are no tool calls, emit `done`. Otherwise run each call: names in `LOCAL_TOOLS` run locally, the rest go to `session.mcp.call_tool`. Errors go back to the model as `{"error": ...}` JSON so it can recover.
4. History stays in `session.messages` in OpenAI chat format.

## Key config (`app/config.py`, env vars)

- `llm_base_url` is the OpenAI-compatible SIXT gateway; `llm_model` defaults to `claude-haiku-5.5`. The budget is limited, so prefer small or mid-sized models.
- `llm_max_requests_per_minute=50` (gateway limit is 60 req/min, 1M tok/min); `llm_timeout_s=60`.
- `sixt_mcp_url` is streamable HTTP with no auth. The MCP server is stateful per conversation (draft bookings), which is why each chat gets its own MCP session.
- `cors_origins` defaults to the Vite dev server `localhost:5173`.

## SIXT MCP tools (verified against the live server)

URL `sixt_mcp_url`, streamable HTTP, no auth, no per-tool permission checks (every tool is callable, including the destructive ones). 14 tools. List them yourself with `GET /api/tools`. Args marked `*` are required; all tools also take optional `language`, and most take `currency`.

| Tool | Args | Notes |
|---|---|---|
| `SuggestLocations` (read) | `query*`, `vehicle_type`, `location_purpose` | START HERE. Free-text search for branches, airports, cities and addresses. |
| `SelectLocation` | `location_id*`, `location_purpose`, `vehicle_type` | Call once for pickup and once for return (once if they are the same place). Gives the `*_location_selection_id`s. |
| `GetOffers` (read) | `pickup_location_selection_id*`, `return_location_selection_id*`, `pickup_date*`, `return_date*`, `pickup_time`, `return_time`, `driver_age`, `vehicle_type`, `car_group_types`, `show_electric_only`, `show_cheapest_only`, `show_most_expensive`, `min_bags_count`, `min_passengers_count`, `transmission_type`, `has_navigation`, `offer_matrix_id`, `page` | Gives `offer_matrix_id` and `offer_id`. |
| `CreateBooking` | `offer_matrix_id*`, `offer_id*` | Creates a draft. Returns `booking_id`, vehicle, `total_price` and currency. |
| `ConfigureDriver` | `booking_id*`, `first_name`, `last_name`, `email`, `phone_number`, `date_of_birth`, `street`, `city`, `zip_code`, `country_code`, `tax_id`, `company`, `clear_address`, `clear_tax_id`, `clear_company` | The driver defaults to the logged-in customer. |
| `GetMileagePlans` | `booking_id*` | Then `ConfigureMileagePlan`. |
| `ConfigureMileagePlan` | `booking_id*`, `plan_number*` | Call after the user picks a plan. |
| `GetProtectionPackages` (read) | `booking_id*` | |
| `GetAddOns` (read) | `booking_id*` | Extras such as GPS, an additional driver or a child seat. |
| `ConfigureAddOns` | `booking_id*`, `packages`, `product_options` | `packages` takes protection package ids. |
| `GetBookingSummary` (read) | `booking_id*` | Full summary. Show it before confirming. |
| `ConfirmBooking` (DESTRUCTIVE) | `booking_id*`, `confirmed*`, `agreed_total_price`, `consent_ids` | Creates the reservation on the user's account. Final and cannot be undone. Only after explicit user confirmation. |
| `GetBooking` (read) | `reservation_id*`, `last_name`, `email` | An existing reservation. |
| `CancelBooking` (DESTRUCTIVE) | `reservation_id*`, `confirmed*`, `last_name`, `email`, `agreed_amount`, `agreed_currency` | The server requires `GetBooking` for the same `reservation_id` earlier in the same conversation. |

Flow: `SuggestLocations` → `SelectLocation` → `GetOffers` → `CreateBooking` → `ConfigureDriver` / `GetMileagePlans`+`ConfigureMileagePlan` / `GetProtectionPackages`+`GetAddOns`+`ConfigureAddOns` → `GetBookingSummary` → `ConfirmBooking`.

The state (draft bookings, the GetBooking-before-CancelBooking rule) is per MCP session. Reuse the chat's `McpSession` and don't open a new one mid-flow. The server's URL says "stage", so reservations are probably not real, but this is unverified. Treat `ConfirmBooking` and `CancelBooking` as real anyway.

## Conventions / gotchas

- Run from `backend/`: the `.env` path and pytest `pythonpath=["."]` are relative to it.
- anyio context managers must be exited by the task that entered them, so all MCP calls go through `McpSession._submit` (queue to the worker task). Don't call `mcp.Client` directly.
- Add a mock tool by adding an entry to `LOCAL_TOOLS` in `app/mock/tools.py` (OpenAI function definition + async handler); the agent picks it up automatically.
- Sessions live in memory only (single worker); there is no persistence.
- `ConfirmBooking` should only be called after the user explicitly confirms (enforced by the prompt).

## Commands

```
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
pytest
ruff check . && ruff format .
```

## `card-swiper/`: Tinder-style car picker (React, separate from the Python app)

A self-contained React 19 + TS + Vite module that lives in `backend/` for now. It is meant to be moved to `frontend/` by plain copying, so the production folders (`src/swiper`, `src/car`) import nothing outside themselves. It doesn't touch the FastAPI app or the Makefile.

```
card-swiper/
├── package.json        # react 19; dev: vite 8, @vitejs/plugin-react, typescript ~7, vitest 5
├── vite.config.ts      # dev port 5174 (frontend uses 5173)
├── index.html          # mounts src/demo/main.tsx (mock harness only)
└── src/
    ├── swiper/         # PRODUCTION
    │   ├── types.ts    # SwipeItem {id}, CardSwiperEvents<T>, CardSwiperProps<T>, CardSwiperHandle {skip, book}
    │   ├── CardSwiper.tsx   # generic deck + mouse drag logic
    │   ├── gesture.ts  # classifyRelease(dx, width) → click | skip | book | snapBack; swipeProgress(dx, width) → [-1, 1]; SWIPE_THRESHOLD = 1/3
    │   ├── SwipeFeedback.tsx  # drag overlay: reject cross / book checkmark (SVG)
    │   ├── gesture.test.ts
    │   ├── PlaceholderCard.tsx  # PLACEHOLDER VISUAL: colour rectangle + circle
    │   └── swiper.css  # card 320x440
    ├── car/            # PRODUCTION
    │   ├── types.ts    # Offer (= one GetOffers offer, snake_case as sent by the MCP server) + Money/OfferPrice/VehicleImage(Group); `Car extends SwipeItem, Offer` with id = offer_id
    │   └── offer.ts    # carFromOffer(), offerImageUrl(offer, 'small'|'medium'|'large') (sideview), formatPrice(), priceParts() (prefix/whole/rest/suffix via Intl formatToParts), driveType()
    ├── car-card/       # PRODUCTION: CarCard.tsx + carCard.css (swipe-card face, passed as renderCard in the demo)
    ├── car-details/    # PRODUCTION: CarDetails.tsx + carDetails.css (the description window)
    ├── hint/           # PRODUCTION: HoverHint.tsx (HoverHint, CursorHint) + hoverHint.css (hover descriptions); useRestHint.ts (rest-detection hook); hint.ts (HINT_DELAY_MS, HINT_MOVE_TOLERANCE_PX, movedTooFar) + hint.test.ts
    ├── placeholders/events.ts  # PLACEHOLDER callbacks for booking / default view (console.info '[PLACEHOLDER EVENT] …')
    ├── mock/           # MOCK: mockCars.ts (MOCK_OFFERS: 10 real GetOffers offers snapshotted 2026-11-28, Munich Airport, 10-13 Dec 2026, expired ids; MOCK_CARS = MOCK_OFFERS.map(carFromOffer)). Images load from sixt.com.
    └── demo/           # dev harness wiring mock cars + placeholder events
```

**Contract.** `<CardSwiper items renderCard? onShowDetails onBook onDepleted />`:
- **Click.** Clicking the card, with less than 3 px of movement, calls `onShowDetails(item)` and the card stays.
- **Left drag.** Dragging left by at least ⅓ of the card width shows the next card. After the last card, `onDepleted()` fires once and the deck renders `null`. An empty list also fires it, on mount.
- **Right drag.** Dragging right by at least ⅓ of the width runs the exit animation (300 ms). The deck then closes for good and calls `onBook(item)`. `onDepleted` does not fire in this case.
- **Short drag.** A drag shorter than ⅓ of the width snaps the card back (200 ms).
- **Connecting real views.** Pass different callbacks or a `renderCard`, and extend `Car`. The swiper needs no code changes for either. The swiper only reads `id`, and ids must be unique.
- **Resetting.** The deck doesn't reset when `items` changes. Change its React `key` to restart it.

**Description window (`car-details/CarDetails.tsx`).** `<CarDetails car onBack onReject onBook />` is a modal overlay (fixed backdrop, 360 px window) with the offer's large sideview image on top (`object-fit: contain`), then `title`, `subtitle` and a spec list (passengers, bags, transmission, electric/hybrid, price per day, total), Back at the top left (clicking the darkened backdrop outside the window also calls `onBack`), Reject at the bottom left and Book at the bottom right. The buttons are 44 px circles (#343a40) with SVG icons instead of text: a left arrow (Back) and a cross (Reject) in #f8fbfc, and a cart (Book) in #ff5000. On hover the background and the icon colour swap. Only the spec list scrolls (`overflow-y: auto`); the rest stays fixed. It only emits events. The host wiring is in `demo/DemoApp.tsx`: `onShowDetails` stores the car and shows the window over the still-mounted deck. Back closes it. Reject and Book close it, then call `swiperRef.current.skip()` / `.book()`.

**Car card (`car-card/CarCard.tsx`).** The background is #f8fbfc (the light shadow is on `.card-swiper__content`, since it clips its children) and the image is the medium sideview image (`object-fit: contain`). Below it are two rows, all text black and in system-ui. Row 1 has the `title` (20 px bold, wraps) on the left and the prices on the right (`flex: none`, so they never clip). The per-day price is #ff5000 with a 30 px whole amount, and the total is #758990 with an 18 px whole amount to the right of it. The currency sign, cents and suffix are 14 px / 12 px. Row 2 is 13 px: body style · seats · bags · drive (Electric/Hybrid/Combustion) · transmission. The info block has 1rem padding at the bottom. GPS and other features aren't in the GetOffers offer data (there's only a `has_navigation` filter), so they're a TODO in the component.

**Hover hints (`hint/HoverHint.tsx`).** Every button is wrapped in `<HoverHint text placement? align? className?>`, a `position: relative` inline-flex span. Once the mouse rests on the button for `HINT_DELAY_MS` (500 ms) without moving more than `HINT_MOVE_TOLERANCE_PX` (4 px), a small bubble with `role="tooltip"` shows (#343a40 background, #f8fbfc text, 12 px). Moving further hides it and restarts the timer from the new point. Leaving or pressing the mouse hides it. `placement` is top or bottom. `align` is center, start or end, for buttons near the window's clipping edge. The hint texts are "[verb] [noun]", "[noun]" or "[verb]", and each button's `aria-label` matches its hint. CarDetails: Back = "Close details" (bottom, start; the absolute position is on the `.car-details__back-hint` wrapper), Reject = "Reject offer" (start), Book = "Approve offer" (end). The darkened backdrop around the window also shows "Close details". It calls `useRestHint()` directly, only while the mouse is over the backdrop itself (`e.target === e.currentTarget`), and renders a `CursorHint` (fixed, 12/16 px below-right of the rest point). Any new button gets a hint too.

**Swipe feedback (`swiper/SwipeFeedback.tsx`).** An SVG overlay (viewBox 320x440, the fixed card size) inside `.card-swiper__content`, so it moves with the card and is clipped to its corners. `swipeProgress(dx, width)` is -1/+1 exactly when a release would skip/book (same `SWIPE_THRESHOLD` as `classifyRelease`). Dragging left grows two 26 px #343a40 lines from the bottom corners of the image area (y=320, above the info text) to the opposite top corners (a full cross = rejectable). Dragging right draws one 24 px #ff5000 checkmark polyline (about 230 px wide) centered on the image area above the info text (full = bookable). Both use `stroke-dashoffset` with `pathLength=1`. The transition is off while dragging and follows the snap-back/exit duration otherwise.

**Deck handle.** `<CardSwiper ref={swiperRef}>` exposes `CardSwiperHandle { skip(), book() }`. They play the same exit animation as a swipe and fire the same events (`onBook`, `onDepleted`). They do nothing unless the deck is `idle`.

**Implementation notes (`CardSwiper.tsx`).**
- **Phases.** The phase is one of `idle | dragging | exiting | closed`.
- **Starting a drag.** `mousedown` only counts while `idle` and only for the left button.
- **Tracking the drag.** `mousemove` and `mouseup` are listened for on `window` while dragging. A `mousemove` with `buttons === 0` means the button was released outside the window.
- **Callbacks.** They are read through a latest-ref, so hosts can pass inline functions.
- **Firing `onDepleted` once.** A ref guards it, which keeps StrictMode from firing it twice.
- **Exit animation.** `exitCard()` runs it for both drag release and the handle. It ends on `setTimeout(EXIT_MS)`, not on `transitionend`.
- **Card remount.** The card has `key={current.id}`, so it remounts for each new item.

**User preferences for this module:**
- Mouse only.
- Don't add extra input checks, limitations or extensions.
- No README; TODOs go inline.
- Keep mock, placeholder and production code in separate folders.

**Known minor issues (left alone on purpose):**
- Pressing the mouse during the 200 ms snap-back makes the card jump.
- A width of 0 would classify every release as `book`. The card has a fixed width, so this can't happen today.
- Starting a drag can select text outside the card.

**Verified:**
- The build and the gesture tests pass.
- A temporary jsdom interaction test passed all of its checks under StrictMode. It was deleted afterwards and isn't in the repo.
- The details window and the `skip()`/`book()` handle build and type-check, but neither them nor the animations have been checked in a real browser yet.
- The car card was checked in a headless Edge screenshot. sixt.com's bot protection blocks headless browser user agents, so a normal UA had to be passed.

```
cd card-swiper
npm install
npm run dev      # http://localhost:5174
npm test
npm run build    # tsc --noEmit && vite build
```
