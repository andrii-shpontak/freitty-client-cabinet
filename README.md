# Freitty — Client Cabinet

Three-screen client cabinet for a cross-dock / consolidation logistics platform:
**Dashboard**, **Order List**, **Order Detail** — built as a real full-stack app
(TypeScript backend + TypeScript frontend + PostgreSQL), from the mockups in
`refs/Freitty_For_Candidate.html`.

## Stack

| Layer | Choice |
|---|---|
| Monorepo | pnpm workspaces + Turborepo |
| Backend | NestJS 12 on Fastify |
| ORM / DB | Prisma 7 · PostgreSQL 16 |
| Frontend | React 19 · Vite · TanStack Query · React Router |
| Styling | Tailwind v4 with the mockup palette as design tokens |
| Charts | Recharts |
| Shared contracts | `packages/contracts` — Zod schemas shared by API and web |
| Auth | Google Sign-In (OIDC), verified server-side, plus our own session JWT |
| Authorization | `ADMIN` / `DISPATCHER` enforced by a global guard on the API |
| PDF / QR | `pdf-lib` for the Bill of Lading, `qrcode` for share links |
| E2E | Playwright + Chromium (`apps/e2e`) |

## Layout

```
apps/
  api/    NestJS API — auth, orders, dashboard, hubs, carriers, health
  web/    React SPA
  e2e/    Playwright suite driving the real stack in a browser
packages/
  contracts/      Zod schemas + inferred types shared across the stack
  tsconfig/       shared TS presets
  eslint-config/  shared flat ESLint config (incl. the kebab-case file policy)
docs/plans/       planning docs and the authoritative domain/API spec
```

Every file and folder is kebab-case, enforced by `eslint-plugin-check-file`.

## Running locally

```bash
pnpm install
pnpm db:up            # Postgres 16 in Docker on localhost:5435
pnpm db:migrate       # apply migrations
pnpm db:seed          # seed the mockup data (27 orders, 10 weeks of history)
pnpm dev              # API on :3001, web on :5173
```

The API reads `apps/api/.env`, the web app `apps/web/.env` — see the `.env.example`
next to each for the full list.

### Signing in

Google Sign-In is the real authentication path: the browser gets a Google **ID token**,
the backend verifies its signature against Google's JWKS and checks `iss`, `aud` and
`exp` before trusting anything in it, then issues our own short-lived access JWT plus a
rotating refresh token in an `httpOnly` cookie. Roles come from our database, never from
the Google profile.

Point `GOOGLE_CLIENT_ID` (API) and `VITE_GOOGLE_CLIENT_ID` (web) at the same OAuth
client ID — the backend needs it as the token's `aud`, the frontend to render the
button. The login screen falls back to a plain email form whenever the web-side value
is empty, so a missing client ID looks like a design choice rather than an error.

`POST /auth/dev-login` issues the same token pair for a seeded user without a password.
It is gated behind `AUTH_DEV_LOGIN_ENABLED`, which returns 404 when off: on locally,
where the Playwright suite signs in through it, and on the demo deployment, so a
reviewer can sign in as `user1@freitty.demo` (`ADMIN`) without being on the Google
client's test-user list. Off is what a real production deploy sets, leaving Google as
the only way in — with it on, anyone who knows a seeded address is that user.

The form that sends it is a separate build-time decision on the web side: the dev server
always shows it, a deploy only with `VITE_DEV_LOGIN_ENABLED=true`. Both switches have to
be on for the e-mail path to exist, and `VITE_*` values are inlined at build time, so
changing that one needs a rebuild rather than a restart.

## Verification

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test        # 137 unit tests — contracts 8, api 92, web 37
```

Pass no worker flags: every package's own `test` script already runs vitest with
`--no-file-parallelism`, and turbo rejects flags it does not recognise.

Unit tests cover the parts where a bug is expensive and invisible: Google ID-token
verification and JWT rotation (including wrong `aud`, expired, forged signature and
replayed refresh tokens), `GET /orders` filtering + pagination + tab counters, the
dashboard aggregations, order-number generation for consolidation orders, the
status-transition state machine, the role checks, and share-token forgery.

### End-to-end

```bash
pnpm dev         # in one terminal — API :3001, web :5173, seeded database
pnpm e2e         # in another — 21 Playwright specs against the running stack
```

The suite drives a real Chromium over every screen and writes screenshots to
`apps/e2e/screenshots/`. Each spec asserts on rendered content **and** on the absence
of runtime errors — uncaught exceptions, `console.error`, and any response ≥ 400 — since
a blank page caused by a render crash still returns HTTP 200. It also asserts that no
screen scrolls horizontally.

## Deployment

All three services live in one Railway project: **Postgres**, **api**, **web**.

- **API** → `apps/api/Dockerfile`, configured by the root `railway.json`. The container
  runs `prisma migrate deploy` on every boot and seeds **only** when `SEED_ON_BOOT=true`
  — the seed truncates every table, so it is an explicit opt-in for the first deploy
  rather than something that runs on each restart. Health check: `/api/v1/health`.
- **Web** → `apps/web/Dockerfile`: Vite build, then `serve -s dist`, where `-s` is what
  keeps a reload of `/orders/FR001676` from 404-ing on static files. Its Railway service
  must be pointed at **`railway.web.json`**; config in a file overrides the dashboard, so
  a web service left on the default `railway.json` silently builds the API image instead.
- Two `*.up.railway.app` subdomains are **different sites** — `up.railway.app` is a public
  suffix — so the refresh cookie needs `COOKIE_SAMESITE=none` on the API. Under the `lax`
  default the browser never sends it cross-site and every silent refresh fails, ending each
  session at the next reload. `none` implies `Secure`, makes `POST /auth/refresh` and
  `/auth/logout` check the `Origin` header (they are the only routes the cookie alone
  authenticates), and refuses to boot on a non-HTTPS `CORS_ORIGINS`. Keep `lax` when both
  halves share a domain.

`VITE_API_URL` and `VITE_GOOGLE_CLIENT_ID` are inlined at build time — the Dockerfile takes
them as `ARG`s, so changing either requires a **rebuild**, not a restart. Set
`PUBLIC_WEB_ORIGIN` to the public web origin: it is the base of every generated share link.
Left empty it falls back to the first `CORS_ORIGINS` entry, which is right for local dev and
wrong for anything else. The deployed web origin also has to be listed in the Google client's
authorized JavaScript origins, or the button loads and then rejects every sign-in.

Step-by-step: **`docs/plans/deploy-runbook.md`**.

## Docs

- `docs/plans/top-level-plan.md` — scope, decisions and their rationale.
- `docs/plans/domain-and-api-spec.md` — the authoritative domain model and API contract.
- `docs/plans/status.md` — what is done, what was found and fixed, what is left.
- `docs/plans/second-pass-report.md` — one-page status table for the second pass.
- `docs/plans/deploy-runbook.md` — the exact deployment procedure.
- `docs/presentation.md` — the demo walkthrough.
