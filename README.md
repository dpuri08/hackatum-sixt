# SIXT · Burn the Funnel (hackaTUM 2026)

An AI-native car rental assistant. Instead of the offer list → packages → add-ons → checkout funnel,
the customer describes the trip by voice or text, the assistant asks only for what's missing, and it shows
cars with reasons, a quote and a handoff to checkout.

## Frontend development

- [AGENTS.md](AGENTS.md) — concise AI coding instructions. [Cursor reads this file directly](https://cursor.com/docs/rules); no duplicate rule files are needed.
- [PRODUCT.md](PRODUCT.md) — product context, existing capabilities and open decisions.
- [Frontend plan](docs/frontend-plan.md) — scope, MVP sequence, acceptance checks and a starting prompt (Russian).
- [UI contract](docs/ui-contract.md) — shared state, component boundaries and API integration (Russian).

## Run it locally (for judges)

**You need:** Python 3.11+, Node.js 20.19+ (or 22.12+), Git. A modern Chrome or Edge is best (voice input and "Hey MATE" use the browser's speech recognition).

```bash
git clone https://github.com/dpuri08/hackatum-sixt.git
cd hackatum-sixt
make install      # Python venv + backend packages, frontend packages (about a minute)
make dev          # backend on :8000 and frontend on :5173 (Ctrl+C stops both)
```

Then open **http://localhost:5173**.

- **No API key needed.** Without an LLM key, MATE understands messages with its built-in rule-based parser. Car availability and prices come from SIXT's hackathon test system (MCP), with sample data as a fallback if it's unreachable.
- **Optional LLM key:** `cp backend/.env.example backend/.env` and set `LLM_GW_API_KEY` for natural-language understanding through the SIXT LLM gateway.
- **Without `make` (e.g. Windows):**
  ```bash
  cd backend && python -m venv .venv && .venv/Scripts/pip install -r requirements-dev.txt   # macOS/Linux: .venv/bin/pip
  .venv/Scripts/uvicorn app.main:app --port 8000                                           # macOS/Linux: .venv/bin/uvicorn
  # second terminal:
  cd frontend && npm install && npm run dev
  ```

**Things to try**
1. Type or say: *"Car for 4 people at Munich Airport from 10 Dec 10:00 to 12 Dec 18:00, budget 300 euros"*.
2. Swipe right on a car (or press →) to get the quote, then **Continue to checkout**.
3. Open **My bookings** in the header and click **Change with MATE**: *"Move it to 11 Dec 09:00 until 13 Dec 18:00"*, or **Cancel booking**.
4. Click **End trip now (demo)** on a booking, and MATE asks how the trip was.
5. Allow the microphone and say **"Hey MATE"** for hands-free input.
6. Also see **Dashboard** and the **Protection Pass** concept page in the header.

Nothing is really booked or charged: bookings are samples stored locally.

## Stack

| Layer    | Tech |
|----------|------|
| Frontend | React 19, Vite, TypeScript, Tailwind CSS v4, Zustand, react-markdown, lucide-react |
| Backend  | Python, FastAPI, Pydantic, official MCP Python SDK, OpenAI SDK (SIXT LLM gateway) |

## Setup

```bash
make install
cp backend/.env.example backend/.env   # then fill in LLM_GW_API_KEY if you have one
make dev                               # backend :8000, frontend :5173
make test                              # backend tests + lint, frontend lint + build
```

Without an LLM key everything still works: the backend falls back to a rule-based parser and template replies.

### Dashboard

Choose **Dashboard** in the header or open [the dashboard](http://localhost:5173/dashboard) directly. The dashboard uses local demo data and runs with just the frontend. Trip Map loads MapLibre GL JS and OpenFreeMap tiles over the internet. The four city photos and rental summaries are available locally.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

To run Dashboard browser checks, install the root dependencies with `npm ci`, then run `npx playwright install chromium` and `npx playwright test`.

## MATE

MATE is the assistant's name. It plans and books trips on the home page, and it is the only way to change a
booking afterwards:

- **Bookings are saved** when the customer continues to checkout (`backend/app/bookings/`, SQLite). Without a
  login, a random id kept in the browser (`X-Customer-Id`) separates one browser's bookings from another's.
  This is not authentication; production needs SIXT's customer login.
- **Manage and edit bookings** (`/bookings`, the calendar icon in the header) lists them. "Change with MATE"
  opens a MATE conversation about that booking: move dates or times, change the pickup or return place, pick a
  different car, or cancel. MATE re-checks availability, keeps the booked car when it's still available, shows
  the new price against the old one, and saves only after the customer confirms. Changes and cancellations
  close `AMEND_CUTOFF_HOURS` before pickup.
- **After every trip** MATE asks "How was your trip?" (stars and an optional comment), on the bookings page and
  on the home page.

## Backend: conversational booking API (`/api/v1`)

The API contract, with example JSON, is in **[docs/API.md](docs/API.md)**. The OpenAPI explorer is at `http://localhost:8000/docs`.

```
UI ──► /api/v1 ──► ConversationEngine (state machine, rules)
                      │  understanding   ──► TripExtractor: LLM (gateway) or rule-based fallback
                      │  phrasing        ──► ReplyWriter: LLM rephrase with a number guard, or templates
                      │  facts           ──► LocationService · InventoryService · PricingService
                      │                       WeatherService · BookingService
                      └─ ConversationStore (in-memory, TTL)
```

**Division of labour.**
- The language model only turns customer words into structured trip details and rephrases questions.
- Availability, prices, vehicle features, weather and bookings come only from the services.
- Recommendation reasons are built from service data.
- A rephrase that adds any number, price or currency not in the backend's draft is discarded.

**Conversation rules, enforced in the backend** (`app/conversation/engine.py`):
- At most **2 follow-up questions** before cars are shown. The first message doesn't count.
- A question asks only for search essentials (pickup location, pickup and return time), grouped together.
- The backend searches as soon as those details are complete, with no confirmation step.
- After the limit, anything still missing is collected as inline fields (`collect_fields`), not another question.
- Every detail can be corrected by message or `PATCH /trip`. Results refresh, and `changes` lists what changed.

```
backend/app/
  api/v1.py                    REST endpoints (conversations, messages, trip edits, selection, handoff)
  conversation/engine.py       state machine: extraction → trip state → question | fields | search | quote | handoff
  conversation/state.py        trip/conversation state + the ConversationView response schema
  conversation/recommend.py    filtering, ranking, reasons and "no results" suggestions
  conversation/view.py         state → ConversationView
  conversation/store.py        in-memory store (swap for Redis/DB)
  conversation/container.py    picks implementations from settings
  nlu/llm.py                   LLM extractor (tool call) + LLM rephraser with safety guard
  nlu/rules.py, nlu/dates.py   offline rule-based extractor (also used in tests)
  integrations/base.py         service interfaces
  integrations/mock/           SAMPLE data implementations (all marked is_sample / source "mock")
  integrations/sixt_mcp/       SIXT hackathon stage system: locations, availability, indicative prices
  api/routes.py, services/     the earlier free-form agent endpoint (/api/chat) used by the current UI
```

### What is mocked

Locations, availability and prices come from **SIXT's MCP server (test system)** by default (`INVENTORY_PROVIDER=sixt_mcp`).
Each call has a timeout (`SIXT_TIMEOUT_S`) and one automatic reconnect. If SIXT still fails, that request switches to the
sample data, maps SIXT branches to matching sample branches (for example "München Flughafen" to Munich Airport), and keeps
the conversation on sample data from then on. The response then reports `data_sources.*: "mock"` and the notice
"SIXT's system didn't respond…". With `INVENTORY_PROVIDER=mock`, everything uses sample data (offline use and tests).

| Service | Source | Fallback / notes |
|---|---|---|
| Locations | SIXT `SuggestLocations` (bookable branches; city names return their branches) | 6 sample branches in Munich, Berlin, Hamburg and Frankfurt |
| Availability & vehicles | SIXT `SelectLocation` + `GetOffers`: real test offers with car images. GetOffers reports no equipment, so `features` stays empty and no equipment is claimed. | 9 sample vehicle groups, rates and features |
| Price quote | The SIXT offer's own total, labelled indicative. `CreateBooking` is never called, because it creates a draft reservation. | Sample daily rate × days + location fee |
| Weather | always `mock`: a deterministic sample forecast with confidence levels, unavailable beyond 10 days | No weather integration or credentials exist in the project. |
| Booking | always `mock`: a sample handoff with `live_booking_created: false` and `payment_taken: false` | Never books and never charges. |

All sample results carry `is_sample: true` / `source: "mock"`, and the API response includes plain-language `notices`.

### Environment variables (`backend/.env`, never committed)

| Variable | Default | Purpose |
|---|---|---|
| `LLM_GW_API_KEY` | empty | SIXT LLM gateway key (`sk-…`). Empty means rule-based parsing and template replies. |
| `LLM_BASE_URL` | `https://llm.orange.sixt.com/v1` | OpenAI-compatible gateway |
| `LLM_MODEL` | `claude-haiku-5.5` | Small or mid models recommended (budget) |
| `NLU_PROVIDER` | `auto` | `auto` (LLM if key set) · `llm` · `rules` |
| `INVENTORY_PROVIDER` | `sixt_mcp` | `sixt_mcp` (SIXT test system, with sample-data fallback) · `mock` (sample data only) |
| `SIXT_TIMEOUT_S` | `20` | Per-call timeout before a retry, then the fallback |
| `SIXT_MCP_URL` | hackathon stage URL | SIXT MCP endpoint (no auth) |
| `DEFAULT_CURRENCY` | `EUR` | Used when a budget has no currency (marked `currency_assumed`) |
| `CONVERSATION_TTL_MINUTES` | `60` | In-memory conversation lifetime |
| `MAX_RECOMMENDATIONS` | `8` | Ranked cars per search (the UI shows them as a swipe deck) |
| `BOOKINGS_DB_PATH` | `data/bookings.sqlite3` | Where bookings made through MATE are stored (SQLite, git-ignored) |
| `AMEND_CUTOFF_HOURS` | `6` | MATE can change or cancel a booking until this many hours before pickup |
| `WEATHER_ENABLED` | `false` | Sample weather forecast in results and weather-aware ranking. Off: no forecast is shown or used. |
| `DEMO_TOOLS` | `true` | Shows "End trip now (demo)" on the bookings page so MATE's trip check-in can be demoed |

### Needed for real SIXT bookings

None of this exists in the project yet:

1. **Production SIXT APIs and credentials** for branch search, live availability and offers (with equipment data such as drivetrain and winter tyres), and binding quotes. The stage MCP server is a test system with no auth.
2. **A booking and checkout integration** (reservation create, confirm and cancel, plus SIXT's checkout or payment page), implemented as a `BookingService` that returns a real `checkout_url`. Payment should stay on SIXT's PCI-compliant checkout, never in this backend.
3. **Customer identity** (SIXT login/OAuth) for personal rates, driver profiles and stored payment methods.
4. **A weather provider** (for example DWD or a commercial API) with a key, plus geocoding of the destination, implemented as a `WeatherService`.
5. **Production infrastructure**: a shared `ConversationStore` (Redis or DB), rate limits, logging without personal data, and legal review of the assistant's wording around weather and safety.

## Frontend

```
frontend/src/
  App.tsx, components/  chat UI (currently uses /api/chat; migrate to /api/v1 when the new design lands)
  store/chat.ts         Zustand chat state
  lib/api.ts            SSE stream client
```

## Notes

- MCP endpoint: `https://hackatum26-mcp-stage.goorange.sixt.com/customer/mcp` (stage, no auth, nothing charged).
- The legacy `/api/chat` agent can create stage bookings through the MCP tools. Use made-up driver details and cancel test bookings.
