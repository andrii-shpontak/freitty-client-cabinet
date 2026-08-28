# Freitty Client Cabinet — what was built and why

A walkthrough for the demo. Live app, then this document for the reasoning.

## 1. What the task asked for, and what shipped

Three screens — Dashboard, Order List, Order Detail — as a working web application with a
TypeScript backend, a TypeScript frontend and PostgreSQL, deployed and reachable by link.
All three are implemented, plus a fourth screen the plan committed to: a working
**New Order** flow (type picker → form → review → create), including saving and resuming
drafts.

Everything on screen comes from the API. There is no data hardcoded in the frontend.

## 2. Architecture

```
apps/web   React 19 + Vite + TanStack Query + React Router + Tailwind v4
                    |  REST /api/v1, bearer access token + httpOnly refresh cookie
apps/api   NestJS 12 on Fastify — auth, orders, dashboard, hubs, carriers, health
                    |  Prisma 7
           PostgreSQL 16
packages/contracts   Zod schemas + inferred types, imported by BOTH sides
```

**Why a separate API instead of Next.js fullstack.** The brief says "backend + frontend".
A standalone API makes the boundary visible and provable: you can curl it, it has Swagger
at `/api/docs`, and the frontend is demonstrably a client rather than a rendering layer.

**Why NestJS.** Modules, DI and guards give the codebase an obvious shape — `orders/`,
`dashboard/`, `auth/` each own their controller, service and mapper. The global `AuthGuard`
plus a `@Public()` decorator makes "everything is protected unless explicitly opened" the
default rather than something you remember per route.

**Why Prisma.** Migrations, a typed client and `db seed` in one tool. The seed is a
first-class part of this project, not an afterthought — see §5.

**Why `packages/contracts`.** This is the piece worth pausing on. One Zod schema defines
`CreateOrderInput`; the browser validates the wizard form against it and the API validates
the request body against the same object. Adding a field is one edit, and both sides stop
compiling until they agree.

## 3. The domain model

Two order types drive almost every design decision.

- **Cross-Dock** — one order, one `Ref N`, freight in and straight back out.
- **Consolidation** — one master order with N `sub_order` rows (`FR001676-1..3`), each with
  its own `Ref N` and pallet count.

The rest hangs off `order`: `operation` (Unloading / Disposal / Restack / Loading),
`supply` (billable stock items), `order_event` (the timeline and the KPI source),
`payment`, `attachment`, `comment`.

**Order Detail is two pages, not one.** `cross-dock-detail` reproduces the mockup — dock
schematic, Expected vs Actual with the delta, Operations and Supplies tables.
`consolidation-detail` is its own layout built around the sub-order tree and master-level
aggregates. Shared chrome (header, icon bar, meta grid, badges) is factored out; the bodies
are deliberately not merged. A single component with `type === 'CONSOLIDATION'` branches
scattered through it would have been worse to read and worse to extend.

**Money is integer cents everywhere.** No floats touch a price.

## 4. Authentication

Real auth, verified server-side.

1. The browser gets a **Google ID token** via Google Identity Services.
2. It posts that token to `POST /auth/google`.
3. The API verifies it with `google-auth-library` — signature against Google's JWKS, plus
   `iss`, `aud` and `exp`. **Nothing in the payload is trusted before the signature checks
   out.**
4. The API issues its own short access JWT (15 min, held in memory) and a refresh token
   stored **hashed** in the database and returned as an `httpOnly` cookie.
5. `POST /auth/refresh` rotates and revokes the old token; `POST /auth/logout` revokes it.

Roles (`ADMIN` / `DISPATCHER`) come from our database, never from the Google profile.

**One honest caveat.** No Google OAuth client ID was available for this environment, so the
API also exposes `POST /auth/dev-login`, which issues the same token pair for a seeded user.
It is gated behind `AUTH_DEV_LOGIN_ENABLED` and returns 404 when that flag is off. The
Google path is fully implemented and is the production path; the flag exists so the demo is
reachable without provisioning OAuth credentials.

## 5. The seed is where the honesty lives

The mockup shows specific numbers — `All 27`, `Cross-Dock 18`, `Alerts 2`,
`Active Orders 7`, `Best week: W7`. It would have been easy to hardcode those. Instead the
seed is built so the real queries produce them, and it **asserts every one of them and
throws if the data drifts**.

Two things that came out of insisting on that:

- **Everything is anchored to `now()`.** The first version pinned the history to the
  mockup's "17 Apr". Since the mockup itself labels that date "today", the faithful reading
  is that it *is* today — and anchoring to a literal April date meant every "last 30 days"
  query returned nothing a few months later. The seed now places its most recent day at
  today and keeps every relative offset, so the dashboard is populated whenever it is
  deployed.
- **The growth figure reads +20%, not the mockup's +18%.** Completed loads run 24 over the
  trailing four weeks against 20 in the four before. No integer prior-count lands on exactly
  +18% while holding the 30-day total at 24, so the seed asserts the number the data actually
  produces. Spend growth *is* exactly +18%, and W7 is still the peak spend week.
- **"Completed (30 d) = 24" cannot mean closed orders.** With 27 orders and 7 active, closed
  can only reach 20. It means completed *loads* — `LOADING` operations — since one shipment
  can take several truckloads. The KPI card, the chart bars and the growth figure now all
  count the same thing, which they did not at first: the page was briefly showing 24 in one
  place and 19 in another.

## 6. Filtering, counting and paging are the backend's job

`GET /orders` takes tab, hub, date range, status, search, page and limit, and returns the
page plus `tabCounts`. All of it is SQL — the counters are grouped queries, not rows loaded
and tallied in JavaScript, and the tab counters reflect the *other* active filters so they
stay useful as you narrow down.

The tab counters are a **partition**, which is the only way the mockup's arithmetic works:
`27 = 1 draft + 2 alerts + 18 cross-dock + 6 consolidation`. A flagged cross-dock order is
counted under Alerts and not under Cross-Dock. The raw type totals in the table are 19/8 —
deliberately different from what the tabs show.

All list state lives in the URL, so a filtered view is shareable and the back button works.

## 7. What is deliberately a stub

Per the plan: Chat, Share QR, BOL PDF, Settings, `+ Operation`, `+ Supply`, and the Pipeline
kanban view. They render visibly disabled with a tooltip rather than pretending to work. The
Pipeline tab names its seven columns so the intent is legible.

The timeline (`🕘`) is **not** a stub — it reads `GET /orders/:number/timeline`.

## 8. Testing

Not chasing coverage. Tests sit where a bug is expensive and invisible:

- Google ID-token verification and JWT rotation, including wrong `aud`, expired tokens,
  forged signatures and replayed refresh tokens.
- `GET /orders` filtering, pagination and `tabCounts`.
- Order-number generation, including concurrent creation.
- The dashboard aggregations.
- The shared `CreateOrderInput` rules, including the draft relaxation.

Order-number generation is worth a mention: it takes a Postgres advisory lock inside the
same transaction as the insert, so two simultaneous creates cannot claim the same
`FR00XXXX`. It is tested with five concurrent creates.

## 9. What I would do next

- Pipeline kanban with role-limited drag-and-drop (client can only move Draft → Ready).
- Real file upload for order photos; they are placeholder tiles today.
- Code-split the frontend bundle — Recharts dominates it.
- Move `Comment` and `Attachment` from counts to actual working features.
