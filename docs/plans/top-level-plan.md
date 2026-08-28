# Freitty Client Cabinet — топ-левел план

> Джерела: `refs/Freitty_For_Candidate.html` (макети), `refs/59b2fec6-3c03-40a2-9e06-c48f3c77d797.jpg` (текст тестового завдання).
> Статус: чернетка на узгодження. Після правок розгортається в повне ТЗ.

## Вимоги тестового завдання

- Реалізувати три екрани як робочий веб-застосунок — **backend + frontend**.
- **TypeScript** і на backend, і на frontend.
- **PostgreSQL** як БД (обовʼязково).
- Решта стека — вільний вибір, обмежень немає.
- Дані віддає backend через API (не захардкоджені на фронті).
- БД заповнена прикладними даними (беремо з макетів).
- Верстка близька до макета; pixel-perfect не вимагається.
- Базова якість коду: структура, читабельність.
- Задеплоїти (Vercel / Render / Railway / Fly.io) — має відкриватися за посиланням.
- Міні-презентація: показати задеплоєний застосунок і розповісти, що і як зроблено.
- Вихідний код віддавати не потрібно.

---

## Що дає макет (факти з HTML)

Три екрани, спільний shell: sidebar `Orders / Settings`, topbar (search, баланс, 🔔, user chip).

### 01 Dashboard (`/dashboard`)

- KPI: `Active Orders 7 (▲2 this week)`, `Completed (30 d) 24`, `⚠ Need Attention 3` — широка картка на 2 слоти з розбивкою `2 · awaiting your action` + `1 · alert (photo missing · FR001674)`.
- Секція `Active Orders` — 4 картки ордерів + `View all →`.
- Блок `📊 Your activity` з перемикачем `Day / CW / Month / Quarter`, два графіки (bar «Completed orders» по тижнях W1–W10, area/line «Spend») і рядок підсумків: `+18% vs previous month`, `spent · avg $/order`, `Best week: W7`.

### 02 Order List (`/orders`)

- Таби з лічильниками: `All 27 / Cross-Dock 18 / Consolidation 6 / Alerts 2 / Drafts 1`.
- Фільтри: `Hub: All | Markham | Toronto`, `Date: Last 30 days | Today | This week`, `Status: Any | New | In progress`.
- Перемикач вигляду: `⊞ Cards · ☰ Table · ⎔ Pipeline`. Pipeline описаний приміткою: kanban на 7 колонок — Draft · Ready · In Progress · Consolidated · In Transit · Deconsolidated · Closed; drag-drop обмежений роллю (клієнт тільки Draft → Ready).
- `📥 Export CSV`, `+ New Order`, пагінація `Showing 6 of 27`, картка `DRAFT-003` з `Continue editing →`.

### 03 Order Detail (`/orders/FR001383`)

- Header: `Order#`, бейджі `Cross-Dock`, `● On Stock`, `Loading in progress`, `Ref N: REF-1012`, чип `by U2 · DISP`, `⚠ Actual ≠ Expected`.
- Icon-bar: `💬 0/0`, `📷 0/5`, `$`, `🖨`, `📦`, `🕘` + `📷 Share QR`, `📥 BOL PDF`, `✏️ Edit`.
- Read-only банер (Transfer між хабами робить тільки call center).
- Мета-грід 2×7: Customer, Hub, Services (Transload / Restock & Rework), Date, Declared q-ty, Actual q-ty (`Δ +2`), Trailer type · Carrier, Phone, Truck/trailer, Dock, Assigned to, Status flow, Deltas detected.
- Схема доку (Markham Hub, Dock 12 · Bay B, припаркований TRL-8830).
- Три картки: `Expected (BOL) 10`, `Actual (warehouse) 12 (+2)`, `Warehouse note` з фото-мініатюрами.
- Таблиця **Operations**: Unloading / Disposal / Restack / Loading — trailer, q-ty, unit, applied at, дії.
- Таблиця **Supplies** (Straps / Corners / Shrink wrap) з `Supply subtotal → Invoice line items`.

### Доменні висновки з макета

- Ордер має **два типи**: `CROSS_DOCK` (один `Ref N`) і `CONSOLIDATION` (N сабордерів `FR001676-1..3`, кожен зі своїм `REF-100x` і кількістю палет).
- Ролі: `Admin` (U1) і `Dispatcher` (U2–U4); є ще driver (U5) і floor lead (U6) на боці хабу.
- Всі грошові значення в макеті замасковані як `$1` — реальні цифри вигадуємо.

---

## 1. Стек (рекомендація)

| Шар | Вибір | Чому |
|---|---|---|
| Monorepo | **pnpm workspaces + Turborepo** | вимога; turbo дає кеш і один `pnpm dev` |
| Backend | **NestJS + Fastify adapter** | модулі/DI/валідація/Swagger — найкраще виглядає на презентації «архітектура» |
| ORM | **Prisma** | міграції + typed client + `prisma db seed` з коробки |
| БД | **PostgreSQL 16** | вимога завдання |
| Frontend | **React 19 + Vite + TanStack Query + React Router** | швидко; чистий поділ FE/BE (видно, що дані йдуть по API) |
| Стилі | **Tailwind v4 + CSS-змінні під палітру макета** | `#1F2A3A` sidebar, `#ED1C2E` accent, `#2E75B6`, `#F7F9FC` bg |
| Графіки | **Recharts** | bar + area з макета 1:1 |
| Контракти | **`packages/contracts` із Zod-схемами** | одні типи на FE і BE — сильний аргумент на презентації |
| Auth | **Google Sign-In (OAuth 2.0 / OIDC) + власний session JWT** | без паролів і без email-інфраструктури; бек верифікує підпис Google |

Свідомо **не** беремо Next.js fullstack: завдання явно каже «backend + frontend», окремий API демонструє більше.

## 2. Структура монорепо

```
freitty-client-cabinet/
├─ apps/
│  ├─ api/          # NestJS: modules orders, sub-orders, operations,
│  │                #   supplies, hubs, users, dashboard, health
│  └─ web/          # Vite React SPA
├─ packages/
│  ├─ contracts/    # zod-схеми + інферені типи + enum-и домену
│  ├─ eslint-config/
│  └─ tsconfig/
├─ docs/
│  └─ plans/
├─ pnpm-workspace.yaml
└─ turbo.json
```

## 3. Правило kebab-case

Усі файли й папки — kebab-case, з самого початку.

- `eslint-plugin-check-file` у shared-конфізі:
  - `check-file/filename-naming-convention` → `KEBAB_CASE` для `**/*.{ts,tsx}`, з `ignoreMiddleExtensions: true` (щоб `order-card.test.tsx` проходив);
  - `check-file/folder-naming-convention` → `KEBAB_CASE` для `apps/*/src/**`.
- Виняток-лист: `README.md`, `Dockerfile`, `prisma/schema.prisma`, `vite-env.d.ts` — стандартні імена.
- React-компоненти: файл `order-card.tsx`, експорт `OrderCard` — імʼя файлу і імʼя символа розводимо навмисно.
- `lint-staged` + pre-commit hook, щоб не проскочило.

## 4. Модель даних (первинний зріз)

- `company`
- `user` — googleSub (unique), email, name, avatarUrl, role `ADMIN | DISPATCHER`, companyId, lastLoginAt
- `refresh_token` — userId, tokenHash, expiresAt, revokedAt
- `hub` — Markham (ON), Toronto
- `carrier` — name, phone
- `order` — number, type, status, refN, hubId, scheduledAt, declaredQty, actualQty, unitType, trailerType, dock, destination, assignedToId, createdById, nextAction, nextActionDueAt, flags[]
- `sub_order` — parentId, code (`FR001676-1`), refN (`REF-1001`), palletQty, alertFlag
- `operation` — orderId, kind (`UNLOADING | DISPOSAL | RESTACK | LOADING`), trailer, qty, unit, appliedAt, billable, commentCount, photoCount
- `supply` — orderId, sku, category, qty, unitPriceCents, lineTotalCents
- `attachment` — фото до ордера/операції
- `comment` — чат
- `invoice` / `payment` — мінімально, під бейдж `$` і графік Spend
- `order_event` — для `🕘` timeline і розрахунку KPI

Гроші — `Int` у центах, не float.

## 5. API (REST, `/api/v1`)

Усі роути, крім `/auth/*` і `/health`, закриті `AuthGuard`.

```
POST /auth/google                      → приймає Google ID token, віддає access JWT + refresh cookie
POST /auth/refresh                     → ротація refresh-токена
POST /auth/logout                      → відкликає refresh-токен
GET  /users/me                         → профіль поточного юзера

GET  /dashboard/summary?period=30d     → KPI + need-attention breakdown
GET  /dashboard/activity?granularity=  → ряди для двох графіків + summary
GET  /orders?tab=&hub=&status=&dateFrom=&dateTo=&q=&page=&limit=&view=
     → { items, total, tabCounts:{all,crossDock,consolidation,alerts,drafts} }
GET  /orders/:number                   → повний детальний DTO (+subOrders, operations, supplies, totals)
GET  /orders/:number/timeline
POST /orders                           → створення Cross-Dock / Consolidation (+ sub-orders)
PATCH /orders/:number                  → редагування чернетки
POST /orders/:number/submit            → DRAFT → READY
GET  /orders/export.csv
GET  /hubs
GET  /health
```

Фільтрація, пагінація і лічильники табів — **на бекенді** (це прямо перевіряють: «дані віддає backend»).

## 6. Seed

- Точні дані з макета: 2 хаби, 6 юзерів з ролями, ордери `FR001676`, `FR001681`, `FR001674`, `FR001672`, `FR001668`, `DRAFT-003`, `FR001383` з їх сабордерами, операціями і supplies.
- Генератор до **27 ордерів** — щоб `Showing 6 of 27` і лічильники табів були справжні.
- ~10 тижнів історії подій і платежів — щоб графіки Activity/Spend були справжні.

## 7. Деплой

- **Railway**: Postgres + API (Dockerfile, release-команда `prisma migrate deploy && prisma db seed`).
- **Vercel**: web (SPA, `VITE_API_URL` на Railway-домен, CORS whitelist).
- Health-check і публічне посилання в README.

## 8. Етапи

1. Скелет монорепо + tooling + kebab-case правила + CI (lint/typecheck).
2. Prisma-схема + міграція + seed.
3. Auth: Google Sign-In на фронті, верифікація ID-токена і видача session JWT на беку, guard на всіх роутах.
4. API: orders list/detail (найважче), потім dashboard.
5. `packages/contracts` і підключення до обох сторін.
6. UI shell (sidebar/topbar/layout) + design tokens з макета.
7. Dashboard → Order List → Order Detail (два layout-и) → New Order wizard.
8. Деплой + прогін на проді.
9. `docs/presentation.md`: архітектура, чому Nest+Prisma, як влаштована модель `order`/`sub_order`, що спрощено.

---

## Зафіксовані рішення

Ухвалено після першого рев'ю плану. Далі — не обговорюється, тільки уточнюється.

### 1. Auth — реальна авторизація, бек обов'язково перевіряє токени

**Google Sign-In (OIDC).** Обрано замість email/пароля і замість magic-link: немає зберігання паролів, немає потреби в поштовому провайдері й доставці листів — менше рухомих частин і надійніше на демо.

Потік:

1. Фронт вантажить Google Identity Services, юзер тисне `Sign in with Google` → отримуємо **Google ID token** (JWT).
2. Фронт шле його на `POST /auth/google`.
3. Бек верифікує токен через `google-auth-library`: підпис по Google JWKS, `iss`, `aud` = наш client ID, `exp`. **Ніякої довіри до payload без перевірки підпису.**
4. Бек робить upsert юзера по `googleSub`, видає власний **access JWT** (короткий, ~15 хв, у памʼяті фронта) і **refresh-токен** в `httpOnly` + `Secure` + `SameSite` cookie.
5. Кожен запит до API проходить через `AuthGuard`, який валідує наш access JWT. Публічні лише `/auth/*` і `/health`.
6. `POST /auth/refresh` — ротація refresh-токена; `POST /auth/logout` — відкликання.

Роль (`ADMIN` / `DISPATCHER`) береться з БД, не з Google-профілю. Перший вхід невідомого email — або прив'язка до seed-юзера за email, або створення `DISPATCHER` (уточнити на етапі реалізації).

### 2. Pipeline (kanban) — таб-заглушка; створення ордера — в скоупі

`⎔ Pipeline` показуємо неактивним табом. Якщо буде час — доробимо (drag-drop між колонками, обмежений роллю).

**Створення ордера (`+ New Order`) — не stretch-goal, а обовʼязкова частина скоупу.** Деталі — в рішенні 8.

### 3. Мова — англійська повністю

Весь UI, назви в коді, коментарі, README, seed-дані — англійською. Українською — **тільки плани і внутрішні доки** в `docs/`.

### 4. Заглушки — дефолт, з можливістю доробки

Реалізуємо: `+ New Order` (див. рішення 8), `Export CSV`.
Заглушки (неактивні або мінімальні кнопки): Chat, Share QR, BOL PDF, Settings, `+ Operation`, `+ Supply`.
**Якщо встигнемо** — доробляємо будь-що з цього списку, пріоритет за фактом.

### 5. Order Detail для Consolidation — окремий layout

Робимо **дві окремі детальні сторінки**, а не один universal-компонент:

- `cross-dock-detail` — 1:1 за макетом (dock schematic, Expected/Actual, Operations, Supplies).
- `consolidation-detail` — власний layout із деревом сабордерів (`FR001676-1..3`), їх `Ref N`, кількостями палет, статусами і агрегатами по master-ордеру.

Спільне (header, icon-bar, мета-грід, badges) виносимо в shared-компоненти, різне — не змішуємо.

### 6. Стилі — Tailwind

Tailwind v4 + CSS-змінні з палітрою макета. CSS Modules не використовуємо.

### 7. Тести — тільки на ключових функціях

Не женемось за покриттям. Тестуємо те, де баг непомітний і дорогий:

- верифікація Google ID-токена і видача/ротація session JWT (включно з негативними кейсами: чужий `aud`, протермінований, підроблений підпис);
- фільтрація + пагінація + `tabCounts` у `GET /orders`;
- агрегації `GET /dashboard/summary` і `/dashboard/activity`.

Решта — без тестів.

### 8. Створення ордера — реалізуємо

`+ New Order` — робочий флоу, а не кнопка. Мінімальний, але наскрізний: фронт → валідація по спільній Zod-схемі → `POST /api/v1/orders` → запис у Postgres → редірект на detail створеного ордера.

**Крок 1 — Type picker.** Дві картки: `Cross-Dock` і `Consolidation` (стилі `.tp-card` вже є в макеті).

**Крок 2 — Форма (wizard, стилі `.wz` з макета).**

- Спільні поля: Hub, Ref N, scheduled date, carrier, trailer type, destination, declared q-ty + unit, коментар.
- Cross-Dock: services (Transload / Restock & Rework / Storage / Pickup).
- Consolidation: динамічний список сабордерів — код генерується як `<order>-N`, кожен зі своїм Ref N і кількістю палет.

**Крок 3 — Review → Create.**

Бекенд:

- `POST /orders` — валідація, генерація наступного номера `FR00XXXX` у транзакції, створення `order` + `sub_order[]` + стартового `order_event`, `createdById` з JWT.
- `PATCH /orders/:number` — редагування чернетки, `POST /orders/:number/submit` — `DRAFT → READY`.
- Збереження як **Draft** підтримуємо — макет має картку `DRAFT-003` з `Continue editing →`, тож флоу має замикатися.

Тестами покриваємо генерацію номера і створення Consolidation із сабордерами (рішення 7 доповнюється цим пунктом).
