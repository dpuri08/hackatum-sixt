# Backend: SIXT "Burn the Funnel" API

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
    │   ├── gesture.ts  # classifyRelease(dx, width) → click | skip | book | snapBack; SWIPE_THRESHOLD = 1/3
    │   ├── gesture.test.ts
    │   ├── PlaceholderCard.tsx  # PLACEHOLDER VISUAL: colour rectangle + circle
    │   └── swiper.css  # card 320x440
    ├── car/types.ts    # PRODUCTION: `Car extends SwipeItem` {name, imageUrl, description} + TODO for future fields
    ├── car-details/    # PRODUCTION: CarDetails.tsx + carDetails.css (the description window)
    ├── placeholders/events.ts  # PLACEHOLDER callbacks for booking / default view (console.info '[PLACEHOLDER EVENT] …')
    ├── mock/           # MOCK: mockCars.ts (MOCK_CARS, ids mock-car-1..5; car 1 has a long description), mockCarImage.ts (inline SVG)
    └── demo/           # dev harness wiring mock cars + placeholder events
```

**Contract.** `<CardSwiper items renderCard? onShowDetails onBook onDepleted />`:
- **Click.** Clicking the card, with less than 3 px of movement, calls `onShowDetails(item)` and the card stays.
- **Left drag.** Dragging left by at least ⅓ of the card width shows the next card. After the last card, `onDepleted()` fires once and the deck renders `null`. An empty list also fires it, on mount.
- **Right drag.** Dragging right by at least ⅓ of the width runs the exit animation (300 ms). The deck then closes for good and calls `onBook(item)`. `onDepleted` does not fire in this case.
- **Short drag.** A drag shorter than ⅓ of the width snaps the card back (200 ms).
- **Connecting real views.** Pass different callbacks or a `renderCard`, and extend `Car`. The swiper needs no code changes for either. The swiper only reads `id`, and ids must be unique.
- **Resetting.** The deck doesn't reset when `items` changes. Change its React `key` to restart it.

**Description window (`car-details/CarDetails.tsx`).** `<CarDetails car onBack onReject onBook />` is a modal overlay (fixed backdrop, 360 px window) with the image on top, Back at the top left, Reject at the bottom left and Book at the bottom right. Only the description scrolls (`overflow-y: auto`); the rest stays fixed. It only emits events. The host wiring is in `demo/DemoApp.tsx`: `onShowDetails` stores the car and shows the window over the still-mounted deck. Back closes it. Reject and Book close it, then call `swiperRef.current.skip()` / `.book()`.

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

```
cd card-swiper
npm install
npm run dev      # http://localhost:5174
npm test
npm run build    # tsc --noEmit && vite build
```
