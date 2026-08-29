# Freitty Client Cabinet — Domain & API Contract (AUTHORITATIVE)

> This file is the single source of truth for parallel implementation.
> Every worker codes against these exact names. Do not rename. Do not invent fields.
> If something is genuinely missing, add it here and note it in your report.

## 0. Conventions

- All files and folders: **kebab-case** (`order-card.tsx`, exports `OrderCard`).
- All money: **integer cents** (`Int`), field names end in `Cents`.
- All dates over the wire: **ISO 8601 strings**.
- All UI text: **English**.
- API base path: `/api/v1`.
- Enums are SCREAMING_SNAKE_CASE in DB + wire; display labels live in the web layer.

## 1. Palette / design tokens (from `refs/Freitty_For_Candidate.html`)

```
--fc-sidebar:      #1F2A3A   sidebar bg, headings
--fc-accent:       #ED1C2E   primary button, active nav border, badges/dots
--fc-blue:         #2E75B6   links, secondary border, info accents
--fc-blue-dark:    #1F4E79   order numbers, section titles
--fc-bg:           #F7F9FC   main content bg
--fc-bg-alt:       #F0F2F5   chips, search, topbar buttons
--fc-border:       #E5E7EB
--fc-muted:        #6B7280
--fc-ink:          #1A1A1A
--fc-green:        #16A34A
--fc-orange:       #EA580C
--fc-red:          #DC2626
```

Badge pairs (bg / text):
`new` `#D1FAE5`/`#065F46` · `prog` `#DBEAFE`/`#1E40AF` · `alert` `#FEE2E2`/`#991B1B`
`done` `#E5E7EB`/`#374151` · `warn` `#FEF3C7`/`#92400E` · `consol` `#EDE9FE`/`#5B21B6`
`simple` `#CFFAFE`/`#155E75`

Layout: sidebar `220px` fixed, topbar `~56px`, content padding `24px`, card radius `10px`,
KPI grid `repeat(4,1fr)` gap `12px`, order cards grid `repeat(2,1fr)` gap `14px`.

## 2. Enums (single definition, mirrored in Prisma + contracts)

```
UserRole        = ADMIN | DISPATCHER
OrderType       = CROSS_DOCK | CONSOLIDATION
OrderStatus     = DRAFT | READY | IN_PROGRESS | CONSOLIDATED | IN_TRANSIT | DECONSOLIDATED | CLOSED
OrderFlag       = MISSING_PHOTO | QTY_DELTA | AWAITING_ACTION
OperationKind   = UNLOADING | DISPOSAL | RESTACK | LOADING
UnitType        = STANDARD | XL          // Standard = 48x40
TrailerType     = VAN_53 | REEFER_53 | FLATBED | CONTAINER_40
ServiceType     = TRANSLOAD | RESTOCK_AND_REWORK | STORAGE | PICKUP
SupplyCategory  = SECUREMENT | EDGE_PROTECT | WRAP
OrderEventKind  = CREATED | SUBMITTED | STATUS_CHANGED | OPERATION_ADDED | PHOTO_ADDED | PAID | NOTE_ADDED
```

Status -> badge variant (web-side mapping, put it in `apps/web/src/lib/order-display.ts`):
`DRAFT`->`done`(label "Draft") · `READY`->`new`(label "New") · `IN_PROGRESS`,`CONSOLIDATED`,`IN_TRANSIT`,`DECONSOLIDATED`->`prog`(label "In progress") · `CLOSED`->`done`(label "Completed").
If `flags` contains `MISSING_PHOTO` the card shows the `alert` badge instead, label "Alert".

## 3. Prisma models (exact)

```
Company     id name createdAt
User        id googleSub? email(unique) name shortCode(e.g. "U1") role companyId
            avatarUrl? lastLoginAt? createdAt
RefreshToken id userId tokenHash(unique) expiresAt revokedAt? createdAt
Hub         id code(unique,"MARKHAM") name("Markham") province("ON") city address
Carrier     id name phone?
Order       id number(unique) type status refN? hubId destination
            scheduledAt declaredQty actualQty? unitType trailerType?
            carrierId? driverName? selfPickup(bool) services(ServiceType[])
            dock? truckNumber? trailerNumber? customerName?
            warehouseNote? nextAction? nextActionDueAt?
            flags(OrderFlag[]) declaredUnitBreakdown(Json?)  // e.g. {"STANDARD":15,"XL":3}
            assignedToId? createdById companyId
            totalCents(Int,0) paidAt? invoiceNumber?
            createdAt updatedAt
SubOrder    id orderId code(unique,"FR001676-1") refN palletQty flags(OrderFlag[]) sortIndex
Operation   id orderId kind trailer? qty unitType appliedAt billable(bool)
            commentCount(Int,0) photoCount(Int,0) sortIndex
Supply      id orderId sku category qty unitPriceCents lineTotalCents sortIndex
Attachment  id orderId? operationId? url label createdAt
Comment     id orderId userId body createdAt
OrderEvent  id orderId kind label occurredAt actorId? meta(Json?)
Payment     id orderId? companyId amountCents paidAt invoiceNumber?
```

Indexes: `Order(status)`, `Order(type)`, `Order(hubId)`, `Order(scheduledAt)`, `Order(companyId)`.

## 4. Seed data (must match mockup exactly)

Company: `R-way Transport`.
Hubs: `MARKHAM` "Markham" ON Markham · `TORONTO` "Toronto" ON Toronto.
Users: U1 User 1 ADMIN · U2 User 2 DISPATCHER · U3 User 3 DISPATCHER · U4 User 4 DISPATCHER ·
U5 User 5 DISPATCHER (driver-ish) · U6 User 6 DISPATCHER (floor lead).
Emails `user1@freitty.demo` … `user6@freitty.demo`.
Carriers: `Schneider`, `TForce`, `R-way Transport Inc.` (+1 647 555 0199).

Exact orders (rest generated up to **27 total**, 18 CROSS_DOCK / 6 CONSOLIDATION /
2 with alert flag / 1 DRAFT — counts must satisfy the tab counters):

| number | type | status | hub | date | qty | carrier | destination | by | notes |
|---|---|---|---|---|---|---|---|---|---|
| FR001676 | CONSOLIDATION | IN_PROGRESS | Markham | 12 Apr 09:00 | 15 Std + 3 XL | driver User 5 | Toronto, ON | U1 | 3 sub-orders; next "Loading" |
| FR001681 | CROSS_DOCK | READY | Toronto | 15 Apr 14:00 | 23 Std | Schneider | Detroit, MI | U2 | service STORAGE; next "Waiting for truck" |
| FR001674 | CONSOLIDATION | IN_PROGRESS | Markham | 13 Apr 11:00 | decl 20 / act 18 | TForce | Calgary, AB | U3 | flags MISSING_PHOTO; next "Upload photo" |
| FR001672 | CROSS_DOCK | CLOSED | Markham | 14 Apr 17:30 | 10 XL | self pickup | Brampton, ON | U1 | service PICKUP; paid, invoice #001812 |
| FR001668 | CONSOLIDATION | CLOSED | Markham | 11 Apr | 28 Std | TForce | Toronto, ON | U4 | 4 sub-orders |
| DRAFT-003 | CONSOLIDATION | DRAFT | Markham | 16 Apr | — | — | — | U1 | incomplete |
| FR001383 | CROSS_DOCK | IN_PROGRESS | Markham | 17 Apr | decl 10 / act 12 | R-way Transport Inc. | — | U2 | full detail fixture, see below |

Sub-orders:
`FR001676-1` REF-1001 9 · `FR001676-2` REF-1003 6 · `FR001676-3` REF-1002 12
`FR001674-1` REF-1005 11 · `FR001674-2` REF-1006 7 (flag MISSING_PHOTO)
`FR001668-1` REF-1008 15 · `-2` REF-1009 8 · `-3` REF-1010 20 · `-4` REF-1011 12

`FR001383` detail fixture: refN `REF-1012`, customer `R-way Transport`, hub Markham (ON),
services `[TRANSLOAD, RESTOCK_AND_REWORK]`, date 17 Apr 2026, declared 10 STANDARD,
actual 12 (flag `QTY_DELTA`), trailer `VAN_53`, carrier `R-way Transport Inc.` +1 647 555 0199,
truck `TRK-4521` / trailer `TRL-8830`, dock `Dock 12 · Bay B`, assigned `User 6`,
warehouseNote `"Counted 12 pallets on arrival, BOL says 10. 1 pallet damaged -> routed to Disposal."`

Operations for FR001383 (in order):
`UNLOADING` TRL-8830 12 STANDARD `17 Apr 08:55` billable=true comments 0 photos 4
`DISPOSAL` — 1 STANDARD `17 Apr 09:10` billable=false comments 1 photos 2
`RESTACK` — 11 STANDARD `17 Apr 09:25` billable=false comments 0 photos 1
`LOADING` TRL-8830 11 STANDARD `17 Apr 10:40` billable=true comments 0 photos 0

Supplies for FR001383:
`Straps 12` SECUREMENT qty 4 unit `$3.50` (350) total 1400
`Corners 50` EDGE_PROTECT qty 16 unit `$0.85` (85) total 1360
`Shrink wrap 120g` WRAP qty 2 unit `$14.00` (1400) total 2800
Supply subtotal = 5560 cents.

History: ~10 weeks of `OrderEvent` + `Payment` rows so `/dashboard/activity` W1..W10 is real.
Dashboard KPI targets: Active Orders **7** (+2 this week), Completed 30d **24**,
Need Attention **3** = 2 awaiting action + 1 alert (photo missing · FR001674).
Activity summary: +18% vs previous month, best week W7.

## 5. API contract (`/api/v1`)

All routes except `/auth/*` and `/health` require `Authorization: Bearer <accessToken>`.

### Auth
```
POST /auth/google   body {idToken}          -> {accessToken, expiresIn, user: UserDto}  (+refresh cookie)
POST /auth/dev-login body {email}           -> same. ONLY when AUTH_DEV_LOGIN_ENABLED=true.
POST /auth/refresh  (cookie)                -> {accessToken, expiresIn, user}
POST /auth/logout                           -> 204
GET  /users/me                              -> UserDto
```
`UserDto = {id, email, name, shortCode, role, avatarUrl|null, companyName}`

### Dashboard
```
GET /dashboard/summary?period=30d
-> {
     activeOrders:   {value:7,  deltaLabel:"2 this week", direction:"up"|"flat"|"down"},
     completed:      {value:24, deltaLabel:"same as last month", direction:"flat"},
     needAttention:  {value:3, awaitingAction:2,
                      alerts:[{orderNumber:"FR001674", reason:"photo missing"}]}
   }

GET /dashboard/activity?granularity=DAY|CW|MONTH|QUARTER
-> {
     granularity, buckets:[{label:"W1", completedOrders:number, spendCents:number}, ...],
     summary:{ completedTotal, completedDeltaPct:18, spendTotalCents,
               avgPerOrderCents, bestBucketLabel:"W7", bestBucketSpendCents }
   }
```

### Orders
```
GET /orders?tab=all|crossDock|consolidation|alerts|drafts
           &hub=ALL|MARKHAM|TORONTO
           &dateRange=LAST_30_DAYS|TODAY|THIS_WEEK
           &status=ANY|NEW|IN_PROGRESS
           &q=&page=1&limit=6
-> { items: OrderListItemDto[], total, page, limit,
     tabCounts:{all,crossDock,consolidation,alerts,drafts} }

OrderListItemDto = {
  number, type, status, flags[], refN|null,
  subOrders:[{code, refN, palletQty, flags[]}],   // [] for cross-dock
  subOrderCount, services[], hubCode, hubName,
  scheduledAt, qtyLabel, declaredQty, actualQty|null,
  carrierLabel, destination|null,
  createdBy:{shortCode, name, role},
  nextAction|null, nextActionDueLabel|null,
  trailerSummary|null, isDraft, counts:{comments, photos}
}

GET /orders/:number -> OrderDetailDto = OrderListItemDto & {
  customerName, refN, unitType, trailerType, carrierPhone,
  truckNumber, trailerNumber, dock, assignedTo:{shortCode,name}|null,
  statusFlow:["Draft","Ready","In Progress","Closed"],
  deltaCount, warehouseNote|null,
  expected:{qty, unitLabel}, actual:{qty, delta}|null,
  operations:[{id, kind, trailer|null, qty, unitLabel, appliedAt, billable, commentCount, photoCount}],
  supplies:[{id, sku, category, qty, unitPriceCents, lineTotalCents}],
  supplySubtotalCents, photos:[{id,url,label}],
  totals:{supplySubtotalCents, totalCents}, paidAt|null, invoiceNumber|null
}

GET  /orders/:number/timeline -> [{id, kind, label, occurredAt, actor:{shortCode,name}|null}]
POST /orders            body CreateOrderInput -> OrderDetailDto (201)
PATCH /orders/:number   body UpdateOrderInput -> OrderDetailDto   (DRAFT only)
POST /orders/:number/submit -> OrderDetailDto  (DRAFT -> READY)
GET  /orders/export.csv?<same filters>  -> text/csv
GET  /orders/pipeline?tab=&hub=&dateRange=&status=&q=   (same filters, no page/limit)
     -> { columns: [{status, label, total, orders: OrderListItemDto[]}] }  // 7 columns
GET  /hubs -> [{code,name,province,city}]
GET  /carriers -> [{id,name,phone}]
GET  /health -> {status:"ok", db:"up"}
```

`CreateOrderInput` (zod, shared):
```
{ type: OrderType, hubCode, refN?, scheduledAt, carrierId?|driverName?, selfPickup?,
  trailerType?, destination?, declaredQty, unitType, services: ServiceType[],
  comment?, asDraft?: boolean,
  subOrders?: [{refN, palletQty}]   // required non-empty when type=CONSOLIDATION
}
```
Rules: `CONSOLIDATION` requires >=1 subOrder; `CROSS_DOCK` requires `refN`.
Number generation: next free `FR00XXXX` (max existing +1) inside a transaction.
Sub-order codes: `<number>-<index+1>`. Drafts get number `DRAFT-00N`.

## 6. Package ownership (NO OVERLAP — respect strictly)

```
packages/contracts/src/**              -> worker: contracts
apps/api/prisma/**                     -> worker: db
apps/api/src/main.ts, app.module.ts,
  common/**, config/**, prisma/**,
  auth/**, users/**, health/**         -> worker: api-core
apps/api/src/orders/**, hubs/**,
  carriers/**                          -> worker: api-orders
apps/api/src/dashboard/**              -> worker: api-dashboard
apps/web/  (config, index.html, main,
  app-router, styles, lib/**,
  components/ui/**, layout/**,
  features/auth/**)                    -> worker: web-shell
apps/web/src/features/dashboard/**     -> worker: web-dashboard
apps/web/src/features/orders/list/**   -> worker: web-orders-list
apps/web/src/features/orders/detail/** -> worker: web-orders-detail
apps/web/src/features/orders/create/** -> worker: web-orders-create
```

`apps/api/src/app.module.ts` is owned by **api-core**; other api workers must NOT edit it —
they only create their module files. api-core registers `OrdersModule`, `DashboardModule`,
`HubsModule`, `CarriersModule` up front (they may not exist yet at write time; that is fine,
integration happens at the end).
`apps/web/src/app-router.tsx` is owned by **web-shell**; it imports page components from the
feature folders by their agreed paths listed above.

## 7. Agreed cross-worker file paths (import these, do not invent)

```
@freitty/contracts                       -> all enums, zod schemas, inferred DTO types
apps/api/src/prisma/prisma.service.ts    -> PrismaService (injectable)
apps/api/src/common/guards/auth.guard.ts -> AuthGuard (global), @Public() decorator at
apps/api/src/common/decorators/public.decorator.ts
apps/api/src/common/decorators/current-user.decorator.ts -> @CurrentUser()
apps/web/src/lib/api-client.ts           -> apiFetch<T>(path, init) + ApiError
apps/web/src/lib/query-keys.ts           -> queryKeys
apps/web/src/lib/order-display.ts        -> statusBadge(), typeBadge(), formatQty(), formatMoney()
apps/web/src/components/ui/*             -> Badge, Card, Button, Tabs, Chip, Table, Spinner, EmptyState
apps/web/src/layout/app-shell.tsx        -> AppShell (sidebar + topbar + <Outlet/>)
```

Page component exports expected by `app-router.tsx`:
```
features/dashboard/dashboard-page.tsx            -> DashboardPage
features/orders/list/order-list-page.tsx         -> OrderListPage
features/orders/detail/order-detail-page.tsx     -> OrderDetailPage
features/orders/create/new-order-page.tsx        -> NewOrderPage
features/auth/login-page.tsx                     -> LoginPage
features/settings/settings-page.tsx              -> SettingsPage  (web-shell owns, stub)
```

## 8. Env

```
# apps/api/.env
DATABASE_URL=postgresql://freitty:freitty@localhost:5435/freitty?schema=public
PORT=3001
JWT_SECRET=dev-secret-change-me
JWT_ACCESS_TTL=15m
REFRESH_TTL_DAYS=30
GOOGLE_CLIENT_ID=
AUTH_DEV_LOGIN_ENABLED=true
CORS_ORIGINS=http://localhost:5173
PUBLIC_WEB_ORIGIN=

# apps/web/.env
VITE_API_URL=http://localhost:3001/api/v1
VITE_GOOGLE_CLIENT_ID=
```

`AUTH_DEV_LOGIN_ENABLED` exists because the Google client ID is not available in this
environment; Google verification is fully implemented and is the primary path.

## 9. Resolved dependency versions (already installed — do NOT change)

`nestjs 12` · `@prisma/client 7.10` + `prisma 7.10` · `zod 4` · `google-auth-library 11`
`react 19` · `react-router-dom 7` · `@tanstack/react-query 5` · `recharts 3`
`vite 8` + `@vitejs/plugin-react 6` · `tailwindcss 4` + `@tailwindcss/vite` · `vitest 4`
`typescript 5.9` · `eslint 9` flat config.

**zod v4 API notes:** use `z.email()`, `z.iso.datetime()`, `z.uuid()` (NOT `z.string().email()`).
`z.enum([...])`. `z.infer<typeof X>` unchanged. Error customization uses `{ error: "msg" }`.

**Tailwind v4:** no `tailwind.config.js`. Import via `@import "tailwindcss";` in CSS and
declare tokens in an `@theme { --color-fc-accent: #ED1C2E; ... }` block. Plugin: `tailwindcss()`
from `@tailwindcss/vite` in `vite.config.ts`.

**Prisma 7:** generator output must be explicit, e.g.
`generator client { provider = "prisma-client-js"  output = "../node_modules/.prisma/client" }`.

## 10. `@freitty/contracts` export manifest (code against these names NOW)

`packages/contracts/src/index.ts` re-exports everything from:

```
enums.ts        UserRole, OrderType, OrderStatus, OrderFlag, OperationKind, UnitType,
                TrailerType, ServiceType, SupplyCategory, OrderEventKind
                — each as BOTH a zod schema (`orderStatusSchema`) and a TS union type
                  (`export type OrderStatus = z.infer<typeof orderStatusSchema>`),
                  plus a const array (`ORDER_STATUSES`).
auth.ts         userDtoSchema/UserDto, authResponseSchema/AuthResponse,
                googleLoginInputSchema/GoogleLoginInput, devLoginInputSchema/DevLoginInput
order.ts        subOrderDtoSchema/SubOrderDto, orderListItemDtoSchema/OrderListItemDto,
                operationDtoSchema/OperationDto, supplyDtoSchema/SupplyDto,
                orderDetailDtoSchema/OrderDetailDto, orderTimelineEntryDtoSchema/OrderTimelineEntryDto,
                createOrderInputSchema/CreateOrderInput, updateOrderInputSchema/UpdateOrderInput,
                orderListQuerySchema/OrderListQuery, orderListResponseSchema/OrderListResponse,
                tabCountsSchema/TabCounts,
                orderTabSchema/OrderTab ('all'|'crossDock'|'consolidation'|'alerts'|'drafts'),
                hubFilterSchema/HubFilter ('ALL'|'MARKHAM'|'TORONTO'),
                dateRangeFilterSchema/DateRangeFilter ('LAST_30_DAYS'|'TODAY'|'THIS_WEEK'),
                statusFilterSchema/StatusFilter ('ANY'|'NEW'|'IN_PROGRESS')
dashboard.ts    dashboardSummaryDtoSchema/DashboardSummaryDto,
                activityGranularitySchema/ActivityGranularity ('DAY'|'CW'|'MONTH'|'QUARTER'),
                activityBucketSchema/ActivityBucket,
                dashboardActivityDtoSchema/DashboardActivityDto
reference.ts    hubDtoSchema/HubDto, carrierDtoSchema/CarrierDto
```

Naming rule: schema = `camelCaseSchema`, type = `PascalCase`, const list = `SCREAMING_PLURAL`.

## 11. Resolutions applied while building `@freitty/contracts` (BINDING)

These fill gaps §5 left open. API and web must both honour them.

- `OrderDetailDto`: `customerName`, `trailerType`, `carrierPhone`, `truckNumber`,
  `trailerNumber`, `dock` are **nullable** — `DRAFT-003` has no truck/trailer/dock and
  self-pickup orders have no carrier phone. `unitType` is not nullable.
- `CarrierDto.phone` is **nullable** (only `R-way Transport Inc.` has one in the seed).
- `orderListQuerySchema` defaults every filter to its "show everything" value:
  `tab='all'`, `hub='ALL'`, `dateRange='LAST_30_DAYS'`, `status='ANY'`, `page=1`,
  `limit=6`. `q` is optional with no default. The API can parse raw query params
  straight through the schema without normalising first.
- Datetime fields use `z.iso.datetime({ offset: true })` — both `...Z` and `+HH:MM`
  are accepted, so neither side has to normalise timezone format.
- `updateOrderInputSchema` is the create shape `.partial()`, with no cross-field rules.

## 12. UI kit contract (built by `web-shell` — import, do not re-implement)

`apps/web/src/components/ui/index.ts` barrel exports:

```ts
Badge({ variant: 'new'|'prog'|'alert'|'done'|'warn'|'consol'|'simple', children, className? })
Button(ButtonHTMLAttributes & { variant?: 'primary'|'secondary'|'ghost'|'dark' })   // default 'primary'
Card(HTMLAttributes & { accent?: 'blue'|'green'|'orange'|'red' })
Tabs({ items: {key,label,count?,countVariant?:'default'|'alert'}[], activeKey, onChange:(key:string)=>void, className? })
Chip(ButtonHTMLAttributes & { active?: boolean })
Table<T>({ columns: {key,header,render:(row:T)=>ReactNode,align?,className?}[], data: T[],
           getRowKey:(row:T)=>string, emptyMessage?, className? })
Spinner({ size?: 'sm'|'md'|'lg', className? })
EmptyState({ icon?, title, description?, action?, className? })
ErrorState({ title?, message?, onRetry?, className? })
```

Also available:
```ts
import { apiFetch, ApiError } from '@/lib/api-client';       // or relative path
import { queryKeys } from '@/lib/query-keys';
import { statusBadge, typeBadge, formatQty, formatMoney, formatDate } from '@/lib/order-display';
import { useAuth } from '@/features/auth/auth-context';
// useAuth() -> { user: UserDto|null, isLoading, login(r: AuthResponse), logout(): Promise<void> }
```

Tailwind v4 tokens are live as utilities: `bg-fc-sidebar`, `text-fc-accent`, `border-fc-border`,
`bg-fc-bg`, `text-fc-muted`, `text-fc-blue-dark`, etc. — every token in §1.

`apiFetch` already handles the bearer token, the refresh cookie, and a single-flight
401 -> refresh -> retry. Feature workers just call it inside TanStack Query hooks.

## 13. Sidebar badge

The sidebar "Orders" count badge is wired to `GET /dashboard/summary` -> `needAttention.value`
(the mockup's static `3` equals that figure). Owned by `web-shell`; do not duplicate.

## 14. `tabCounts` is a partition (BINDING — verified against the seeded DB)

The five tab counters are a **true partition** of all orders, not five independent
filters. Precedence: **draft, then alert, then type.**

```
drafts        = status = 'DRAFT'                                              -> 1
alerts        = status <> 'DRAFT' AND 'MISSING_PHOTO' = ANY(flags)            -> 2
crossDock     = status <> 'DRAFT' AND NOT MISSING_PHOTO AND type=CROSS_DOCK   -> 18
consolidation = status <> 'DRAFT' AND NOT MISSING_PHOTO AND type=CONSOLIDATION -> 6
all                                                                           = 27
```

`alerts` means **`MISSING_PHOTO` specifically**, not "any non-empty `flags`".
`AWAITING_ACTION` and `QTY_DELTA` orders stay in their type tab. Using "any flag"
yields 5 and breaks the arithmetic.

The raw type counts in the table are CROSS_DOCK 19 / CONSOLIDATION 8 — deliberately
different from the tab counts, because the two `MISSING_PHOTO` orders (`FR001674`
consolidation, `FR001719` cross-dock) and the one draft are lifted out. That is not a
bug; do not "reconcile" it.

The `tab` **filter** must apply the same precedence, so filtering by a tab returns
exactly the rows its counter counted.

## 15. Time anchoring (BINDING)

The seed anchors its history to **`now()`**, not to a fixed calendar date. The mockup's
`17 Apr 2026` is labelled "today" in the mockup itself, so the anchor day is whatever
today is; every other date keeps its offset from that anchor (`FR001676` 5 days before,
`FR001681` 2 days after, ~10 weeks of events and payments trailing back, W7 the peak).

Consequences:
- All API date logic uses `now()` / `CURRENT_DATE`. No hardcoded reference date, and no
  configurable "demo now" — the data moves, not the queries.
- A deployed demo therefore always shows a populated dashboard and a non-empty
  "Last 30 days" filter, however long after seeding it is opened.
- The seed hard-asserts, measured from `now()`: LOADING operations in the last 30 days
  = 24, active orders = 7, awaiting-action 2, alerts 1, the §14 partition, +18% spend
  delta, and W7 as the single peak bucket.

`Completed (30 d) = 24` counts **`Operation` rows with `kind = LOADING` in the last 30
days**, not closed orders — with 27 orders and 7 active, closed can only reach 19, so a
literal closed-order count cannot produce 24. One shipment can involve several truckloads.

## 16. Deviations from the mockup, and why (final)

Three places where the mockup could not be reproduced literally. Each was resolved in
favour of data that is honestly computed, and each is visible in the running app.

1. **`dateRange` gained an `ALL_TIME` value and defaults to it.** The mockup shows
   `All 27` while the `Last 30 days` chip is active, but the seed necessarily spreads
   orders across ~10 weeks so the activity chart has real history — under a literal
   30-day filter the list showed 17. `ALL_TIME` is the new default and an extra "All
   time" chip sits before the mockup's three, so the default view reads
   `All 27 / Cross-Dock 18 / Consolidation 6 / Alerts 2 / Drafts 1` exactly as drawn.

2. **Growth reads +20%, not the mockup's +18%.** "Completed" means finished `LOADING`
   operations everywhere (see §15). Over the trailing four weeks that is 24 against 20
   in the preceding four — `+20%`. Integer counts cannot land on exactly +18% while also
   holding the 30-day total at 24 (21 prior loads gives +14.3%). The seed asserts the
   real figure rather than bending the data to a decorative number. Spend growth is
   still exactly +18% and W7 is still the peak spend week.

3. **Submitting a draft renumbers it.** `POST /orders/:number/submit` promotes
   `DRAFT-00N` into the next `FR00XXXX` and rewrites its sub-order codes, so a `READY`
   order is never left labelled `DRAFT-`. The mockup only shows the draft state, so this
   fills in behaviour it does not specify.

Also note `@fastify/cors` defaults to `GET,HEAD,POST`; `PATCH` is registered explicitly,
without which the browser blocks draft editing even though the route works.
