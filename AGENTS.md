# Project instructions

## Context

AI-driven car rental for a 2030–2035 product vision, built for hackaTUM. The AI is the primary interface: understand intent, ask useful questions, personalise a rental and help manage it.

- Read `PRODUCT.md` for product facts and open decisions.
- Read `docs/frontend-plan.md` for scope and frontend ownership.
- Read `docs/ui-contract.md` when changing shared state, component boundaries or API integration.
- These documents describe the target MVP; check the code before assuming a feature exists.

## Existing stack

React 19, TypeScript, Vite, Tailwind CSS v4, Zustand, lucide-react. Backend: FastAPI with SSE and SIXT MCP tools. Keep this stack; prefer existing dependencies and small components over new infrastructure.

```text
frontend/src/App.tsx       app composition
frontend/src/components/  existing chat components
frontend/src/store/chat.ts chat state and stream handling
frontend/src/lib/api.ts    POST /api/chat SSE client
frontend/src/index.css     shared tokens and global styles
backend/app/              API, agent, SIXT tools and local mocks
```

## UX rules

- Desktop 16:9 only. Verify 1280×720, 1440×810 and 1920×1080; no mobile layout is required. Keep columns fluid rather than stretching a fixed screenshot.
- The first screen centres on the prompt. Place the voice control at its far right. Ask one useful question at a time, with optional quick answers.
- Show editable trip facts and a small set of explained recommendations. User changes and AI changes must update the same plan.
- Explain a suggestion with its reason, affected items and total price difference. Keep proposals separate from applied changes.
- For the MVP, booking, paid changes and cancellation require an explicit user action after a summary. A pending request is not a confirmed booking.
- Represent loading, empty results, partial streaming, failure and recovery. Preserve input and choices when a request fails.
- Keep tool names, raw JSON and internal IDs out of the normal customer experience; retain them only in an optional debug view.
- Label synthetic weather, profile and calendar data as demo data. Do not imply a connected account or persistent memory that does not exist.
- Keep keyboard navigation, visible focus, accessible control names and reduced-motion support. A microphone must have a text fallback.

## Implementation and teamwork

- Reuse the existing SSE client and Zustand store; add typed domain state rather than another chat transport or duplicate plan state.
- Treat tool results as `unknown` until validated. Do not extract booking data by parsing assistant prose or Markdown.
- Keep shared CSS in `index.css`; use the existing SIXT tokens as the starting point. Visual direction is not yet final.
- Each frontend developer owns the files listed in the plan. Coordinate changes to shared files and contracts before parallel edits.
- Do not change backend payloads, package managers or dependencies incidentally. Keep unrelated local changes intact and secrets out of the frontend.
- Use Impeccable for scoped UX/design work when available; follow the brief's desktop-only constraint. Skill setup failure does not require reinstalling the project.

## Verification

From the repository root:

```sh
npm --prefix frontend run dev
npm --prefix frontend run lint
npm --prefix frontend run build
```

Use Playwright for implemented user flows, mock `/api/chat` for repeatability, and inspect the supported desktop sizes. The existing `tests/example.spec.ts` tests playwright.dev, not this app; adapt the configuration and replace the sample when adding app tests. Do not report those sample tests as product coverage.

For docs-only changes, check links and consistency; no browser run is needed. For code changes, report the commands actually run and any remaining gaps.
