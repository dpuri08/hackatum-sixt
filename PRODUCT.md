# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Desktop computers with 16:9 screens only. Mobile is outside the brief.

## Product Purpose

Car rental in the 2030–2035 horizon. The user describes a trip; an AI assistant asks follow-up questions, remembers answers and personalises the car, insurance and extras. The intended service can manage bookings and proactively suggest changes when relevant conditions, such as weather, change.

The primary interface follows ChatGPT's conversational pattern: a prompt input first, with a voice-assistant control on the far right. The team has four people. The requester is the sole frontend developer.

## Users

People who need a rental suited to their trip and preferences. A narrower target audience has not been chosen. Do not invent a premium-only, business-only or family-only positioning.

## Product Principles

- AI leads the experience and performs useful work throughout the rental journey.
- Answers become reusable context, so users do not repeatedly fill in the same details.
- Recommendations explain their relevance to this person and this trip.
- A proposed change makes its consequences visible before it is applied.

## Operating Context

The repository already uses the SIXT concierge concept: React + Vite + TypeScript + Tailwind + Zustand, with a FastAPI agent connected to SIXT MCP through SSE. Preserve the working foundation.

The requester owns the full frontend, including the conversation, voice input, trip workspace, booking, dashboard and API integration. The implementation sequence is in `docs/frontend-plan.md`.

## Evidence on Hand

- Implemented: text input, streaming assistant messages, raw tool-call cards, chat reset and an in-memory backend session.
- Local demo sources: profile, upcoming trips and city weather in `backend/app/mock/`. These are not live external integrations.
- The backend prompt already requires explicit confirmation before `ConfirmBooking`. Payment is on arrival in the current demo.
- Session history is held in server memory, expires and is not durable user memory. The frontend does not currently restore a session after reload.
- There is no structured trip-plan event, voice implementation or proactive notification channel yet.
- The personal dashboard at `/dashboard` shows mileage, spend, completed rentals and an upcoming itinerary using labelled local demo data. The thirteen tiles share one vertically scrolling grid. The year filter updates rental history and annual figures, including the trip map, driving time, longest rental and spend by trip. The map uses MapLibre GL JS and OpenFreeMap vector tiles to zoom between the region around Germany and four cities: Munich, Vienna, Nuremberg and Frankfurt. The basemap requires internet access. The city photos and demo rental statistics are bundled with the frontend. City counts come from demo rental records. Previously rented models, body-style preferences and saved demo routes cover all years. Rental and upcoming-trip details open within the page.
- Memories spans the first row at the same height as Distance driven. Its blurred filmstrip opens a full-screen wall of five demo photographs from across the rental history, independent of the year filter. Hovering over a print or focusing it reveals the date, location, route and rental car. Selecting the print enlarges it. The Trip stop demo simulates a stop at Marienplatz and lets the user add a photo to that rental. The photo stays in this browser after a reload.
- Root Playwright tests cover dashboard navigation and details at three desktop sizes.

## Proposed MVP and Open Decisions

The proposed demo is one complete trip: intent → clarification → suitable offers → booking summary → confirmation → weather-driven suggestion. A compact trip workspace and editable memory chips are proposed ways to make the AI's work visible, not completed features.

Open: final visual direction, voice technology and depth, persistent preference storage, and live weather delivery. Existing UI copy is English; use it as a working default until the team decides otherwise. The personal dashboard is a separate demo surface outside the conversational booking flow.

The 2030–2035 horizon is a product vision, not a claim that live forecasts or rental inventory exist for those years. Mark any simulated future scenario clearly.
