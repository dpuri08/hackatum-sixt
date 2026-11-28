# SIXT · Burn the Funnel (hackaTUM 2026)

An AI-native car rental concierge. Instead of the offer list → packages → add-ons → checkout funnel,
the customer has a conversation, and an LLM agent drives the **SIXT MCP server** to search, book and manage rentals.

## Frontend development

- [AGENTS.md](AGENTS.md) — concise AI coding instructions. [Cursor reads this file directly](https://cursor.com/docs/rules); no duplicate rule files are needed.
- [PRODUCT.md](PRODUCT.md) — product context, existing capabilities and open decisions.
- [Frontend plan](docs/frontend-plan.md) — scope, MVP sequence, acceptance checks and a starting prompt (Russian).
- [UI contract](docs/ui-contract.md) — shared state, component boundaries and API integration (Russian).

## Stack

| Layer    | Tech |
|----------|------|
| Frontend | React 19, Vite, TypeScript, Tailwind CSS v4, Zustand, react-markdown, lucide-react |
| Backend  | Python, FastAPI, official MCP Python SDK, OpenAI SDK (SIXT LLM gateway), SSE streaming |

```
React chat UI ──POST /api/chat (SSE)──► FastAPI ──► Agent loop ──► SIXT LLM gateway (OpenAI-compatible)
                                                       │
                                                       ├──► SIXT MCP server (14 booking tools)
                                                       └──► Local mock tools (profile, trips, weather)
```

## Setup

```bash
make install
# put your key from SIXT in backend/.env  ->  LLM_GW_API_KEY=sk-...
make dev          # backend :8000, frontend :5173
```

Open http://localhost:5173. Choose **Dashboard** in the navigation or open [the dashboard](http://localhost:5173/dashboard) directly. The dashboard uses local demo data and runs with just the frontend. Trip Map loads MapLibre GL JS and OpenFreeMap tiles over the internet. The four city photos and rental summaries are available locally.

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

To run Dashboard browser checks, install the root dependencies with `npm ci`, then run `npx playwright install chromium` and `npx playwright test`.

## Layout

```
backend/app/
  main.py               FastAPI app + CORS
  config.py             settings from backend/.env
  api/routes.py         /api/chat (SSE), /api/health, /api/tools, /api/mock/*
  services/agent.py     LLM ⇄ tool-calling loop, streams UI events
  services/mcp_client.py  one long-lived MCP session per chat
  services/sessions.py  in-memory chat sessions
  services/llm.py       gateway client + rate limiter (60 req/min limit)
  mock/                 "Want something we don't provide? Mock it!" tools + data
  prompts/system.py     agent persona
frontend/src/
  App.tsx, components/  chat UI, tool-call cards
  store/chat.ts         Zustand chat state
  lib/api.ts            SSE stream client
```

## Notes

- MCP endpoint: `https://hackatum26-mcp-stage.goorange.sixt.com/customer/mcp` (stage, no auth, nothing charged).
- Use made-up driver details and cancel your test bookings when you're done.
- Add a mock tool: add an entry in `backend/app/mock/tools.py`. The agent picks it up automatically.
