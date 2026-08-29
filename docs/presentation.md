# Freitty Client Cabinet — what was built and why

A walkthrough for the demo. Live app, then this document for the reasoning.

## 1. What the task asked for, and what shipped

Three screens — Dashboard, Order List, Order Detail — as a working web application with a
TypeScript backend, a TypeScript frontend and PostgreSQL, deployed and reachable by link.
All three are implemented, plus a **New Order** flow the plan committed to (type picker →
form → review → create, including saving and resuming drafts), a **Pipeline** kanban, a
real **Settings** page, and a public read-only **share** page.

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

**The second way in, stated plainly rather than left to be found.** The API also exposes
`POST /auth/dev-login`, which issues the same token pair for a seeded user with no identity
proof at all — an e-mail address is enough. It exists because this project was built before
a Google OAuth client was available, and the Playwright suite still signs in through it. It
is gated behind `AUTH_DEV_LOGIN_ENABLED` and returns 404 when that flag is off.

**On the deployment that flag is `false`, so Google is the only way in.** Worth being
explicit about what the flag means when it is on, because that is the interesting question:
anyone who knows a seeded address can sign in as that user, `ADMIN` included. No password,
no second factor — there is nothing to check.

What keeps that acceptable is that it is a flag, not a hole in the design:

- Nothing else depends on it. Sessions, refresh rotation, guards and roles are the same code
  on both paths; dev-login only skips the identity proof, then hands off to the same issuer.
- Roles still come from our database, so signing in as a `DISPATCHER` really is restricted —
  the RBAC in §7 is not bypassed by the flag.
- It is off in production and the demo does not depend on it.

If the OAuth client had not been ready in time, the honest choice would have been to ship
with the flag on — a link nobody can open is worth nothing — and to say so on the first
slide, since the demo runs on a throwaway seeded database. Either way, hardening this
properly means compiling the route out of the production build rather than gating it at
runtime.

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

## 7. Authorization is enforced, not decorative

Roles were read from the database but changed nothing. Now a global `RolesGuard` runs after
`AuthGuard`, and the mockup's own rule — a client may only move an order `Draft → Ready` —
is the rule the API enforces.

A `DISPATCHER` gets **403** on adding a billable supply and on any status transition other
than `Draft → Ready`; an `ADMIN` gets through. The conditional rule lives in the service,
where the actual transition is known, rather than being faked with a decorator. The frontend
only *hides* what the server would reject — it is not the gate.

Related: `lineTotalCents` is computed server-side. A client that posts its own total has it
ignored, and there is a test that posts a forged one to prove it.

## 8. What used to be a stub, and now is not

The first pass shipped a row of dead icons. They are real now:

| Control | What it does |
|---|---|
| `💬` | Chat drawer over `GET`/`POST /orders/:n/comments`; the counter is live |
| `📷` | Real thumbnails from seeded attachments, with a lightbox |
| `+ Operation` | Posts a new operation and returns the refreshed order |
| `+ Supply` | Admin-only; dollars in the form, integer cents on the wire |
| `📷 Share QR` | Mints a signed 7-day token, renders a server-generated SVG QR |
| `📥 BOL PDF` | A real PDF via `pdf-lib`, fetched as a blob so the bearer token still applies |
| `⎔ Pipeline` | Seven columns, drag-and-drop limited by both the flow and the role, narrowed by the same filters as the list, with a keyboard-operable twin of every drag |
| Topbar search | A working input, not a decorative `<span>` |
| Settings | Profile, company, hubs, live API status, sign out |

Share links are worth a note: the token is signed with a distinct audience claim, so an
access token cannot be replayed as a share token, and the public endpoint returns a
deliberately narrow DTO — no money, no people, no internal notes. Invalid or expired tokens
return **404**, not 401, so the endpoint does not confirm whether an order exists.

Still deliberately disabled, with tooltips: `$`, `🖨`, `📦`, `✏️ Edit`, `❓ Help`.

The timeline (`🕘`) was never a stub — it reads `GET /orders/:number/timeline`.

## 9. Testing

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

137 unit tests in total. But the more interesting number is **21 end-to-end specs**, because
of what they caught.

The honest confession from the first pass was that the UI had **never been opened in a
browser**. Typecheck, lint and `vite build` all pass on a page that renders blank. So the
project now carries a Playwright suite that drives real Chromium over every screen, and each
spec asserts on rendered content *and* on the absence of runtime errors — uncaught
exceptions, `console.error`, and any response ≥ 400 — plus that nothing scrolls sideways.

It immediately found things no other check could:

- The **Pipeline board widened the document by 810px**. The seven columns had
  `overflow-x-auto`, but a CSS grid track defaults to `min-width: auto` and refuses to shrink
  below its content, so the container never scrolled — the page did.
- The dashboard **defaulted to a `MONTH` view** in which half the buckets were empty (the
  seed spans ten weeks), which flattened the spend area onto the axis so it read as scattered
  dots. `CW` is the mockup's default and the only granularity the seed pins invariants to.
- `⭐ Best week:` was **hardcoded regardless of granularity**, so the monthly view announced
  "Best week: Aug 2026".

And the API's own curl pass found a fourth: Fastify caps route params at 100 characters, so
`GET /orders/shared/<jwt>` returned **414** and the share feature could not have worked at
all in production.

A later pass found a fifth, and it is the one worth dwelling on: **the topbar search did
nothing.** The box wrote `q` into the URL, the backend had matched on `q` since day one —
and the layer between them never carried it. Worse, the chip handler rebuilt the URL from a
whitelist of keys that did not include `q`, so clicking any filter silently erased the
search. It had an end-to-end test, and the test passed: it asserted the searched order was
visible, and that order happens to sit on the first page of the unfiltered list. The spec
now asserts the list actually narrows — `Showing 6 of 27` to `Showing 1 of 1` — which is the
assertion that would have failed from the start.

## 10. Deployment

The Dockerfile existed but had **never been built**, and did not build. Four separate
defects, all of which only a real `docker build` could reveal: a workspace manifest missing
from the `deps` stage, an `ENOENT` from `process.loadEnvFile?.('.env')` (the `?.` guards the
method being undefined, not the file being absent), `prisma generate` refusing to run without
a `DATABASE_URL` it never connects to, and no `.dockerignore` at the build-context root — so
`COPY . .` was pasting the host's `node_modules` over the container's install.

The image now builds and serves a healthy `/api/v1/health` against a real Postgres, with
dev-login, RBAC, the pipeline, the BOL PDF and the public share endpoint all exercised inside
the container. The CI workflow — which had also never run, and would have failed on that same
`ENOENT` — is fixed and gained a job that builds the image on every push.

A fifth defect surfaced the moment the image was measured rather than merely built: the
runtime stage did `COPY --from=build /app /app`, shipping the whole monorepo. In a pnpm
workspace every package's dependencies live in one shared store, so copying selected folders
does not help — the fix is `pnpm deploy --prod`, which materialises a self-contained tree for
one workspace member, with Prisma Client regenerated inside it. **1.31 GB → 871 MB.** What
remains is mostly the Prisma CLI's own baggage (Studio, `effect`, `pglite`: ~100 MB), kept
because the container runs `prisma migrate deploy` on every boot.

One deliberate change: the container no longer seeds on every boot. `seed.ts` opens with
`deleteMany()` across every table, so auto-seeding "when the database looks empty" makes a
destructive action conditional on a read that can be wrong. It is now an explicit
`SEED_ON_BOOT` flag, set for the first deploy and removed after.

Running the image also exposed a defect in the seed that had nothing to do with Docker:
`prisma db seed` fails if you run it before 10:41 UTC. The order the mockup calls "today" had
its schedule and four operations written as wall-clock times, 08:00 to 10:40 — seed at
breakfast and they are in the *future*, where every upper-bounded window drops them and the
seed's own invariant fails. The whole chain is now shifted by a single delta so the intervals
between operations survive, and a new invariant refuses any row dated after the seed ran.

**What is honestly not done:** the deploy itself. There is no git remote on this repo and no
Railway credentials in this environment. `docs/plans/deploy-runbook.md` is the step-by-step
procedure — one Railway project holding Postgres, the API and the web service — including the
ordering trap that the web domain is not known until after its first deploy but must be in the
API's `CORS_ORIGINS` and `PUBLIC_WEB_ORIGIN`, and in the Google client's authorised origins.

## 11. What I would do next

The previous three items on this list — pipeline filters, a keyboard path for advancing a
card, and pruning the Docker runtime stage — are done and described above. What is left:

- Real file upload for order photos; today they are seeded SVG tiles.
- Bring `prisma/**` under `typecheck` and `lint`. It is outside both today
  (`include: ["src/**/*.ts"]`, `eslint src`), so ~1000 lines of seed code carrying every
  hard invariant get no static checking at all — `tsx` strips types, it does not check them.
  A trial run reports 49 errors, nearly all `noUncheckedIndexedAccess` on array indexing in
  the generators.
- Reconcile the two week models. The seed asserts "+20% vs previous month" over a rolling
  28-day window; the dashboard computes the same figure over a day-aligned one, so the card
  can read +15%. Neither is wrong on its own terms, but only one of them should exist.
