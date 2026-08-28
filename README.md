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

## Layout

```
apps/
  api/    NestJS API — auth, orders, dashboard, hubs, carriers, health
  web/    React SPA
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

Because a Google OAuth client ID is not available in this environment, the API also
exposes `POST /auth/dev-login`, which issues the same token pair for a seeded user.
It is gated behind `AUTH_DEV_LOGIN_ENABLED` and returns 404 when that flag is off.
Set `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` and turn the flag off to run
Google-only.

## Verification

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test --runInBand
```

Tests cover the parts where a bug is expensive and invisible: Google ID-token
verification and JWT rotation (including wrong `aud`, expired, forged signature and
replayed refresh tokens), `GET /orders` filtering + pagination + tab counters, the
dashboard aggregations, and order-number generation for consolidation orders.

## Deployment

- **API** → Railway, from `apps/api/Dockerfile`; the release command runs
  `prisma migrate deploy && prisma db seed`. Health check: `/api/v1/health`.
- **Web** → Vercel (`apps/web/vercel.json`), with `VITE_API_URL` pointed at the
  Railway domain and that origin whitelisted in the API's `CORS_ORIGINS`.

## Docs

- `docs/plans/top-level-plan.md` — scope, decisions and their rationale.
- `docs/plans/domain-and-api-spec.md` — the authoritative domain model and API contract.
