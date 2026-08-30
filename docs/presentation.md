# Freitty Client Cabinet

What the task asked for, what shipped, and the decisions worth explaining.

## 1. Task coverage

| # | Requirement | Status |
|---|---|---|
| 1 | Three screens as a working web app | Dashboard, Order List, Order Detail, plus New Order wizard, Pipeline kanban, Settings, public share page |
| 2 | TypeScript on both sides | strict + `noUncheckedIndexedAccess`, 0 typecheck errors |
| 3 | PostgreSQL | PG 16, Prisma 7 |
| 4 | Rest of the stack free | NestJS on Fastify, React 19 on Vite |
| 5 | Data from the backend, not hardcoded | filters, paging, tab counters, kanban columns are all SQL |
| 6 | Database filled with sample data | 27 orders, 56 operations, 33 photos, 12 comments, 11 supplies, 19 payments, 98 events |
| 7 | Layout close to the mockup | verified in Chromium, 14 screenshots, no horizontal overflow |
| 8 | Basic code quality | shared contracts, 137 unit + 21 e2e tests, lint and typecheck clean |
| 9 | Deployed, reachable by link | **not done**: no git remote and no Railway credentials in this environment. Procedure: `docs/plans/deploy-runbook.md` |
| 10 | Mini presentation | this document |

Nothing on screen is hardcoded in the frontend.

## 2. Architecture

```
apps/web   React 19 + Vite + TanStack Query + React Router + Tailwind v4
                    |  REST /api/v1, bearer access token + httpOnly refresh cookie
apps/api   NestJS on Fastify: auth, orders, dashboard, hubs, carriers, health
                    |  Prisma 7
           PostgreSQL 16
packages/contracts   Zod schemas + inferred types, imported by BOTH sides
```

A separate API instead of Next.js fullstack because the brief says backend plus frontend, and a standalone API is provable: you can curl it, Swagger is at `/api/docs`, and the frontend is a client rather than a rendering layer.

NestJS because modules, DI and guards give each area (`orders/`, `dashboard/`, `auth/`) its own controller, service and mapper. The global `AuthGuard` plus a `@Public()` decorator makes "protected unless explicitly opened" the default instead of something you remember per route.

`packages/contracts` is the piece worth pausing on. One Zod schema defines `CreateOrderInput`: the browser validates the wizard form against it, the API validates the request body against the same object, and adding a field stops both sides compiling until they agree.

## 3. Domain model

Two order types drive most design decisions.

- Cross-Dock: one order, one `Ref N`, freight in and straight back out.
- Consolidation: one master order with N `sub_order` rows (`FR001676-1..3`), each with its own `Ref N` and pallet count.

The rest hangs off `order`: `operation`, `supply`, `order_event` (timeline and KPI source), `payment`, `attachment`, `comment`.

Order Detail is two pages, not one. `cross-dock-detail` reproduces the mockup (dock schematic, Expected vs Actual with the delta, Operations, Supplies); `consolidation-detail` is its own layout around the sub-order tree and master aggregates. Shared chrome is factored out, the bodies deliberately are not: one component with `type === 'CONSOLIDATION'` branches scattered through it would be worse to read and worse to extend.

Money is integer cents everywhere. `lineTotalCents` is computed server-side, and a test posts a forged total to prove it is ignored.

## 4. Auth and access control

1. The browser gets a Google ID token via Google Identity Services.
2. It posts that token to `POST /auth/google`.
3. The API verifies it with `google-auth-library`: signature against Google's JWKS, plus `iss`, `aud`, `exp`. Nothing in the payload is trusted before the signature checks out.
4. The API issues its own access JWT (15 min, held in memory) and a refresh token stored hashed in the database, returned as an `httpOnly` cookie.
5. `POST /auth/refresh` rotates and revokes the old token, `POST /auth/logout` revokes it.

Roles (`ADMIN` / `DISPATCHER`) come from our database, never from the Google profile, and a global `RolesGuard` enforces the mockup's own rule. A `DISPATCHER` gets 403 on adding a billable supply and on any status transition other than `Draft → Ready`. The conditional rule lives in the service, where the actual transition is known, not in a decorator. The frontend only hides what the server would reject.

The API also exposes `POST /auth/dev-login`, which issues the same token pair for a seeded e-mail with no identity proof. It exists because the project was built before a Google OAuth client was available, and Playwright still signs in through it. It is gated behind `AUTH_DEV_LOGIN_ENABLED` and returns 404 when the flag is off, which is how the deployment runs, so Google is the only way in there. With the flag on, anyone who knows a seeded address can sign in as that user, `ADMIN` included. Nothing else depends on it: sessions, rotation, guards and roles are the same code on both paths, dev-login only skips the identity proof.

Order lookups by number all go through one `findOrderScoped(number, companyId)` helper, in all 11 places (detail, timeline, comments, operations, supplies, status changes, submit, BOL, share links). Previously only the list query filtered by company, so knowing another company's order number was enough to read and write it. The helper throws `NotFound` rather than `Forbidden`, otherwise the endpoint becomes an oracle for foreign order numbers.

Share tokens carry a distinct audience claim, so an access token cannot be replayed as one, and the public DTO is deliberately narrow: no money, no people, no internal notes. Invalid or expired tokens return 404, not 401.

## 5. The seed

The mockup shows specific numbers (`All 27`, `Cross-Dock 18`, `Alerts 2`, `Active Orders 7`, `Best week: W7`). Hardcoding them would have been easy. Instead the seed is built so the real queries produce them, and it asserts every one and throws if the data drifts.

- Everything is anchored to `now()`. The mockup labels its date "today", so the seed places its most recent day at today and keeps every relative offset. The first version pinned the history to a literal April date, which meant every "last 30 days" query returned nothing a few months later.
- Growth reads +20%, not the mockup's +18%: 24 completed loads over the trailing four weeks against 20 in the four before. No integer prior count lands on exactly +18% while holding the 30-day total at 24. Spend growth is exactly +18%, and W7 is still the peak spend week.
- The seed and the dashboard now measure that growth through the same `buildBucketWindows` / `buildMonthComparisonWindows` helpers. They used to use two window models and disagree (+20% asserted, +15% displayed). Stability was checked at every 7th minute over 40 days: 8200 points, no drift.
- "Completed (30 d) = 24" cannot mean closed orders: with 27 orders and 7 active, closed can only reach 20. It means completed loads, that is `LOADING` operations, since one shipment can take several truckloads. The KPI card, the chart bars and the growth figure count the same thing, which they did not at first.

## 6. Lists, filters, kanban

`GET /orders` takes tab, hub, date range, status, search, page and limit, and returns the page plus `tabCounts`. All of it is SQL: the counters are grouped queries, not rows tallied in JavaScript, and they reflect the other active filters. `GET /orders/pipeline` takes the same parameters minus paging.

The tab counters are a partition, which is the only way the mockup's arithmetic works: `27 = 1 draft + 2 alerts + 18 cross-dock + 6 consolidation`. A flagged cross-dock order counts under Alerts and not under Cross-Dock, so the raw type totals in the table are 19/8, deliberately different from the tabs.

All list state lives in the URL, so a filtered view is shareable and the back button works.

## 7. What used to be a stub

| Control | What it does |
|---|---|
| `💬` | Chat drawer over `GET`/`POST /orders/:n/comments`, live counter |
| `📷` | Real thumbnails from seeded attachments, with a lightbox |
| `+ Operation` | Posts a new operation, returns the refreshed order |
| `+ Supply` | Admin only; dollars in the form, integer cents on the wire |
| `📷 Share QR` | Signed 7-day token, server-generated SVG QR |
| `📥 BOL PDF` | Real PDF via `pdf-lib`, fetched as a blob so the bearer token still applies |
| `⎔ Pipeline` | Seven columns, drag-and-drop limited by flow and role, same filters as the list, keyboard twin of every drag |
| Topbar search | A working input, not a decorative `<span>` |
| Settings | Profile, company, hubs, live API status, sign out |

Still deliberately disabled, with tooltips: `$`, `🖨`, `📦`, `✏️ Edit`, `❓ Help`. The timeline was never a stub, it reads `GET /orders/:number/timeline`.

## 8. Testing, and what it caught

137 unit tests, placed where a bug is expensive and invisible: Google ID-token verification and JWT rotation (wrong `aud`, expired tokens, forged signatures, replayed refresh tokens), `GET /orders` filtering and `tabCounts`, order-number generation, dashboard aggregations, the shared `CreateOrderInput` rules, and tenant scoping against a second company. Order numbers take a Postgres advisory lock inside the same transaction as the insert, tested with five concurrent creates.

The 21 Playwright specs are the more interesting number, because the first pass had never opened the UI in a browser: typecheck, lint and `vite build` all pass on a page that renders blank. Each spec asserts rendered content, the absence of runtime errors (uncaught exceptions, `console.error`, any response >= 400) and that nothing scrolls sideways. What that found:

- The Pipeline board widened the document by 810px. The columns had `overflow-x-auto`, but a CSS grid track defaults to `min-width: auto` and refuses to shrink below its content, so the container never scrolled and the page did.
- The dashboard defaulted to a `MONTH` view in which half the buckets were empty (the seed spans ten weeks), flattening the spend area onto the axis. `CW` is the mockup's default and the only granularity the seed pins invariants to.
- `⭐ Best week:` was hardcoded regardless of granularity, so the monthly view announced "Best week: Aug 2026".
- Fastify caps route params at 100 characters, so `GET /orders/shared/<jwt>` returned 414 and the share feature could not have worked in production. That one came from a curl pass over the API.
- The topbar search did nothing. The box wrote `q` into the URL, the backend had matched on `q` since day one, and the layer between them never carried it; the chip handler also rebuilt the URL from a whitelist without `q`, so any filter click erased the search. Its e2e test passed because it only asserted the searched order was visible, and that order sits on the first page anyway. The spec now asserts `Showing 6 of 27` becomes `Showing 1 of 1`.
- A page reload could sign the user out. `AuthProvider` called `POST /auth/refresh` past the single-flight in `api-client`, so React StrictMode's double mount sent two requests: the first rotated the refresh token, the second replayed the revoked one and got 401, which the app read as the end of the session. `refreshSession()` is now the single entry point. Earlier passes saw the symptom in e2e and wrote it off as Vite warm-up.

## 9. Deployment

The Dockerfile existed but had never been built, and did not build. Four defects only a real `docker build` could reveal: a workspace manifest missing from the `deps` stage, an `ENOENT` from `process.loadEnvFile?.('.env')` (the `?.` guards the method being undefined, not the file being absent), `prisma generate` refusing to run without a `DATABASE_URL` it never connects to, and no `.dockerignore` at the build-context root, so `COPY . .` pasted the host's `node_modules` over the container's install. CI, which had also never run and would have failed on the same `ENOENT`, is fixed and now builds the image on every push.

A fifth surfaced once the image was measured: the runtime stage did `COPY --from=build /app /app`, shipping the whole monorepo. In a pnpm workspace every package's dependencies live in one shared store, so copying selected folders does not help. `pnpm deploy --prod` materialises a self-contained tree for one workspace member, with Prisma Client regenerated inside it: 1.31 GB down to 871 MB. What remains is mostly the Prisma CLI's own baggage (Studio, `effect`, `pglite`, about 100 MB), kept because the container runs `prisma migrate deploy` on every boot.

The container no longer seeds on boot. `seed.ts` opens with `deleteMany()` across every table, so auto-seeding "when the database looks empty" makes a destructive action conditional on a read that can be wrong. It is an explicit `SEED_ON_BOOT` flag now, set for the first deploy and removed after.

Running the image also exposed a seed defect: `prisma db seed` failed if you ran it before 10:41 UTC. The order the mockup calls "today" had its schedule and four operations written as wall-clock times, 08:00 to 10:40, so an early run put them in the future, where every upper-bounded window drops them and the seed's own invariant fails. The chain now shifts by a single delta so the intervals between operations survive, and a new invariant refuses any row dated after the seed ran.

The image builds and serves a healthy `/api/v1/health` against a real Postgres, with dev-login, RBAC, the pipeline, the BOL PDF and the public share endpoint all exercised inside the container.

## 10. What is left

- **The deploy itself.** `docs/plans/deploy-runbook.md` is the step-by-step procedure: one Railway project holding Postgres, the API and the web service, including the ordering trap that the web domain is not known until after its first deploy but must be in the API's `CORS_ORIGINS` and `PUBLIC_WEB_ORIGIN`, and in the Google client's authorised origins.
- Real file upload for order photos. Today they are seeded SVG tiles.
- The e2e suite is not idempotent: the New Order spec really creates an order, so run `pnpm db:seed` before the demo if the counts should match this document.
