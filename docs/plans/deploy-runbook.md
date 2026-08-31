# Deploy runbook — Freitty Client Cabinet

> Закриває пункт ТЗ «задеплоїти, має відкриватися за посиланням»
> (`docs/plans/status.md` §1, рядок 9 — головний невиконаний пункт).
>
> **Схема: усі три сервіси на Railway** — Postgres, API і фронтенд в одному проєкті.
> Вхід — через Google Sign-In на реальному OAuth-клієнті.
>
> Порядок кроків **має значення**: домен фронту невідомий до його першого деплою,
> але потрібен бекенду в `CORS_ORIGINS`. Розділ 6 описує, як це розвʼязати.
>
> Усі команди, назви та значення змінних — дослівно англійською, копіювати як є.

---

## 0. Що вже перевірено локально

Щоб не гадати на живому деплої, обидва образи зібрано й запущено локально перед
написанням цього документа.

**API** (`docker build -f apps/api/Dockerfile -t freitty-api:polish .`):

- контейнер стартує, `prisma migrate deploy` застосовує `20260828175440_init`,
  `prisma db seed` заповнює БД (`[seed] all invariants passed`);
- `GET /api/v1/health` → `{"status":"ok","db":"up"}`;
- `POST /auth/dev-login` → `GET /users/me` з Bearer-токеном → `200`, роль `ADMIN`;
- без токена `GET /orders` → `401`;
- `GET /orders/pipeline` → `200`; `GET /orders/:number/bol.pdf` → `200`, справжній `%PDF-1.7`;
- `POST /orders/:number/share` → лінк, `GET /orders/shared/:token` без авторизації → `200`;
- CORS preflight з домену фронту → `access-control-allow-origin` з цим доменом;
- рестарт **без** `SEED_ON_BOOT` seed не запускає, дані переживають рестарт.

**Фронтенд** (`docker build -f apps/web/Dockerfile -t freitty-web:test .`, образ 288 MB):

- `GET /` → `200`, `<title>Freitty — Client Cabinet</title>`;
- `GET /orders/FR001676` → `200` — SPA-fallback віддає `index.html`, прямі посилання
  на вкладені маршрути не дають 404;
- передані через `--build-arg` `VITE_API_URL` і `VITE_GOOGLE_CLIENT_ID` знайдено як
  літерали в `dist/assets/*`, а `import.meta.env` у зібраних ассетах не лишилось
  **жодного** входження;
- сервер слухає `0.0.0.0:$PORT`.

Тобто конфіги нижче не теоретичні — саме ці збірки працюють.

---

## 1. Передумови

| Потрібно                   | Навіщо                                            |
| -------------------------- | ------------------------------------------------- |
| Акаунт Railway             | Postgres + API + фронтенд                         |
| Проєкт у Google Cloud      | OAuth-клієнт для Google Sign-In (розділ 2)         |
| Акаунт GitHub *(опційно)*  | лише якщо потрібен автодеплой по пушу (§3, варіант A) |
| `openssl` локально         | генерація `JWT_SECRET`                            |

`gh` CLI **не** використовуємо — він не автентифікований. Усі дії в UI
GitHub/Railway/Google через браузер.

### 1.1. Про тріал і білінг

Railway дає **$5 одноразового кредиту**, картка для цього не потрібна. Списання йде за
фактичне споживання RAM і CPU похвилинно. Три наші сервіси в ідлі — приблизно:

| Сервіс            | RAM в ідлі          | ~$/міс |
| ----------------- | ------------------- | ------ |
| API (NestJS)      | ~250 MB             | ~$2.5  |
| Postgres          | ~250 MB + том ~1 GB | ~$2.7  |
| Фронт (статика)   | ~60 MB              | ~$0.6  |
| **Разом**         |                     | **~$6/міс ≈ $0.20/добу** |

Тобто $5 кредиту вистачає приблизно на **3–4 тижні** безперервної роботи.

- **Автоматичного списання на Trial немає.** Коли кредит вичерпано, сервіси
  зупиняються (suspended), дані на томі лишаються, рахунок не виставляється.
- Ризик з'являється лише після власноручного **Upgrade to Hobby** ($5/міс підписки
  плюс доплата за спожите зверху). Якщо апгрейдитись — одразу виставити
  **Workspace → Settings → Usage → hard limit**, він примусово гасить сервіси на
  заданій сумі.
- Саспенд вимкнено (§4.1), тому RAM тарифікується цілодобово незалежно від трафіку.
  Це основна стаття витрат, не трафік.
- Білди теж коштують: Docker-збірка цієї монорепи — кілька хвилин відчутного CPU.
  Десяток передеплоїв за тиждень — ще центів 30–50.

> Railway міняє умови тарифів часто. Перед будь-якою дією в білінгу звірятись із
> <https://railway.com/pricing> і сторінкою **Usage** у своєму воркспейсі.

---

## 2. Google OAuth — клієнт для Sign-In

Потрібен рівно **один** креденшл — **Client ID**. Client secret у цьому флоу не
використовується: браузер отримує ID-токен через Google Identity Services, а бекенд
перевіряє його підпис проти публічного JWKS (`apps/api/src/auth/auth.service.ts`),
обміну кодом на токен немає.

1. **Branding** (<https://console.cloud.google.com/auth/branding>) — заповнити
   **App name**, **User support email**, **Developer contact information**.
   Поля **App homepage / Privacy policy / Terms of service** лишити **порожніми**:
   щойно там з'явиться URL, Google почне вимагати підтверджені **Authorized domains**.
2. **Audience** — тип **External**, статус **Testing**. У блоці **Test users** додати
   кожен Google-акаунт, яким плануєте логінитись (ліміт 100).
   > Найчастіша причина «логін не працює»: акаунта немає в Test users → `Access blocked`.
   > Щоб пускало будь-кого — **Publish app**. Верифікація не потрібна: застосунок
   > просить лише `openid`, `email`, `profile` — це non-sensitive scopes.
3. **Clients** → **Create client** → **Web application**:
   - **Authorized JavaScript origins**: `http://localhost:5173`
     (домен Railway додамо в §6, коли він стане відомий);
   - **Authorized redirect URIs**: **порожньо** — редіректу в цьому флоу немає.
4. Скопіювати **Client ID** виду `1035733380037-….apps.googleusercontent.com`.

Жодних API вмикати не треба — вхід через ID-токен не вимагає окремого enabled API.

**Authorized domains** для `localhost` не заповнюються: Google трактує loopback окремо,
а поле приймає лише top-level private domain, який можна верифікувати. Реальний домен
знадобиться там у §6.

> Зміни в origins Google підхоплює не миттєво — інколи до кількох хвилин. `origin_mismatch`
> одразу після збереження зазвичай означає «зачекай і перезавантаж сторінку логіну».

---

## 3. Джерело деплою: GitHub або CLI

Railway вміє і те, й інше. Обрати один варіант.

**Варіант A — GitHub (автодеплой по пушу).** Створити порожній приватний репозиторій на
<https://github.com/new> (без README, без `.gitignore`, без ліцензії — інакше історія
розійдеться), тоді:

```bash
cd /home/dev/projects/freitty-client-cabinet
git remote add origin git@github.com:<ORG>/<REPO>.git
git push -u origin fix/audit-findings
```

Railway деплоїть із будь-якої гілки — мержити в `main` не обовʼязково, достатньо вказати
`fix/audit-findings` як production-гілку в обох сервісах.

**Варіант B — Railway CLI (без GitHub і без комітів).** Заливає поточну теку як є:

```bash
npm i -g @railway/cli
railway login            # відкриє браузер
railway init             # створити проєкт
railway up --service api # і окремо --service web
```

Мінус: автодеплою по пушу не буде, кожен наступний деплой — руками `railway up`.
Плюс: не вимагає комітити незавершену роботу.

---

## 4. Railway — проєкт із трьох сервісів

<https://railway.app> → **New Project**. У ньому створити:

| Сервіс     | Як створити                          | Config-as-code       |
| ---------- | ------------------------------------ | -------------------- |
| `Postgres` | **New** → **Database** → **Add PostgreSQL** | —             |
| `api`      | **New** → GitHub Repo / `railway up` | `railway.json` (дефолт) |
| `web`      | **New** → GitHub Repo / `railway up` | **`railway.web.json`** ← задати вручну |

### 4.1. Спільні налаштування обох сервісів

- **Root Directory**: `/` — **не** `apps/api` і не `apps/web`. Обидва Dockerfile
  збирають із кореня монорепи, бо їм потрібні `pnpm-lock.yaml`, `pnpm-workspace.yaml`
  і `packages/contracts`.
- **Settings → Deploy → Serverless**: **OFF**. Інакше сервіс засинає без трафіку і
  прокидається холодним стартом на першому запиті.
- **Branch** (лише для варіанта A): `fix/audit-findings` або `main`.

### 4.2. Сервіс `api`

Кореневий `railway.json` уже задає все потрібне — builder `DOCKERFILE`,
`apps/api/Dockerfile`, healthcheck `/api/v1/health` з таймаутом `300`.
300 секунд, а не 120, бо перший деплой додатково виконує seed до старту сервера.
Перевірити варто лише Root Directory.

### 4.3. Сервіс `web`

⚠️ **Найважливіший крок усього розділу.** У **Settings** задати шлях до конфігу:

```
railway.web.json
```

Railway читає config-as-code з кореня джерела для **кожного** сервіса, і конфіг у файлі
**перебиває** налаштування в дашборді. Без цього рядка веб-сервіс підхопить кореневий
`railway.json` і збиратиме API-шний Dockerfile — жодні build-команди в UI цього не
переважать.

`railway.web.json` вказує на `apps/web/Dockerfile` (Vite build → `serve -s dist`) і
healthcheck на `/`.

### 4.4. Змінні середовища сервісу `api`

**Variables** → додати. Колонка «звідки» важлива: не всі значення вводяться руками.

| Змінна                   | Значення                               | Звідки                                                                 | Секрет? |
| ------------------------ | -------------------------------------- | ---------------------------------------------------------------------- | ------- |
| `DATABASE_URL`           | `${{Postgres.DATABASE_URL}}`           | reference-змінна Railway на сервіс Postgres, не копіювати рядок руками  | так     |
| `PORT`                   | `3001`                                 | вводимо явно; збігається з `EXPOSE 3001` у Dockerfile                   | ні      |
| `JWT_SECRET`             | згенерувати: `openssl rand -base64 32` | генеруємо локально, вставляємо                                          | **так** |
| `JWT_ACCESS_TTL`         | `15m`                                  | дефолт зі схеми                                                         | ні      |
| `REFRESH_TTL_DAYS`       | `30`                                   | дефолт зі схеми                                                         | ні      |
| `GOOGLE_CLIENT_ID`       | Client ID з §2                         | той самий рядок, що й `VITE_GOOGLE_CLIENT_ID` у `web`                   | ні      |
| `AUTH_DEV_LOGIN_ENABLED` | `true`                                 | вводимо явно, див. нижче                                                | ні      |
| `CORS_ORIGINS`           | тимчасово `https://example.com`        | справжній домен фронту підставимо в §6                                  | ні      |
| `PUBLIC_WEB_ORIGIN`      | тимчасово `https://example.com`        | той самий домен, підставимо в §6; база для share-лінків                 | ні      |
| `COOKIE_SAMESITE`        | `none`                                 | фронт і API — різні сайти, див. §4.4.1                                  | ні      |
| `NODE_ENV`               | `production`                           | вводимо явно                                                            | ні      |
| `SEED_ON_BOOT`           | `true` **лише на перший деплой**       | вводимо явно, потім видаляємо (§4.6)                                    | ні      |

**Про `DATABASE_URL`.** Записувати саме `${{Postgres.DATABASE_URL}}`, з фігурними
дужками — Railway підставить внутрішній хост, і трафік піде приватною мережею. Якщо
скопіювати рядок руками, при першій ротації паролю або переїзді інстансу API відвалиться
з `P1001`, і виглядатиме це як «база впала».

**Про `AUTH_DEV_LOGIN_ENABLED`.** На цьому деплої лишається **`true`**: рецензент має
зайти за посиланням без запрошення в Test users Google-клієнта, а пункти 2–4
smoke-перевірки (§7) інакше не проходять — Google ID-токен із `curl` не отримати.
Ціна відома і озвучується вголос: будь-хто, хто знає засіяний e-mail
(`user1@freitty.demo`), заходить як цей користувач, включно з `ADMIN`. Демо стоїть на
викидній базі із засіяними даними. Для справжнього прода прапорець ставиться в `false`
— тоді `POST /auth/dev-login` віддає `404`, і єдиний шлях входу це Google.

Форму входу за e-mail на зібраному фронті вмикає окрема змінна `VITE_DEV_LOGIN_ENABLED`
(§4.5): без неї при заданому `VITE_GOOGLE_CLIENT_ID` видно тільки кнопку Google, і
увімкнений прапорець на API нікому не видно.

**Локально прапорець лишається `true`**: на ньому тримається Playwright-сюїт
(`pnpm e2e`), яка логіниться через dev-login.

**Запасний варіант, якщо Google-клієнт до демо не встигне.** Тоді вибір рівно один із
двох, третього немає:

| Варіант | Що отримуєте | Ціна |
|---|---|---|
| `AUTH_DEV_LOGIN_ENABLED=true` | рецензент відкриває лінк і заходить | у демо **немає автентифікації**: будь-хто, хто знає засіяний e-mail, входить як цей користувач, включно з `ADMIN` |
| `AUTH_DEV_LOGIN_ENABLED=false` | вхід лише через Google | без `GOOGLE_CLIENT_ID` увійти не може ніхто, включно з рецензентом |

У такому разі обирати `true` — недоступний застосунок не оцінюється взагалі — і сказати
про це вголос першим же слайдом (`docs/presentation.md` §4), а не чекати питання: демо
стоїть на викидній БД із засіяними даними, і прапорець — це конфігурація, а не діра в
дизайні. Але **основний план — Google**, і тоді на проді прапорець `false`.

`JWT_SECRET` — єдиний справжній секрет, який вводиться руками. Не комітити його в
репозиторій, не класти в `.env.example`.

#### 4.4.1. Чому `COOKIE_SAMESITE=none` тут обовʼязковий

Обидва домени будуть виду `*.up.railway.app`, і це **не** робить їх одним сайтом:
`up.railway.app` входить у Public Suffix List, тому `api-xxx.up.railway.app` і
`web-xxx.up.railway.app` для браузера — різні registrable-домени, тобто **різні сайти**.

Refresh-токен живе в cookie з `SameSite`, а фронт ходить по нього через
`fetch(..., { credentials: 'include' })` (`apps/web/src/lib/api-client.ts`). Під `lax`
браузер таку cookie в cross-site запит **не кладе взагалі**: silent refresh на маунті
завжди падає, після кожного F5 видно екран логіна, а через 15 хвилин (час життя
access-токена) сесія обривається посеред перегляду.

Локально проблеми немає — `localhost:5173` і `localhost:3001` це один сайт, тому дефолт
у `.env.example` лишається `lax`.

Що `none` за собою тягне і що з цим зроблено:

- **Cookie стає `Secure` автоматично.** Браузери відкидають `SameSite=None` без `Secure`,
  тому `secure` виводиться з політики, а не лише з `NODE_ENV`
  (`auth.controller.ts`). На Railway HTTPS є з коробки.
- **Зникає CSRF-захист, який давав `lax`.** Він стосується рівно двох маршрутів —
  `POST /auth/refresh` і `POST /auth/logout`: тільки їх автентифікує сама cookie, решта
  API вимагає `Authorization: Bearer` (`common/guards/auth.guard.ts`), а такий заголовок
  чужий сайт підставити не може. Ці два маршрути звіряють заголовок `Origin` зі
  списком `CORS_ORIGINS` і віддають `403` на чужий. Перевірка вмикається разом із `none`
  і не заважає ні `curl`, ні тестам — вони `Origin` не шлють.
- **`CORS_ORIGINS` стає периметром безпеки.** Тому при `COOKIE_SAMESITE=none` API **не
  стартує**, якщо в списку є не-HTTPS запис або `*` (`config/env.schema.ts`): краще впасти
  на деплої, ніж роздавати сесійну cookie кому завгодно. `http://localhost` лишається
  винятком — браузери вважають loopback довіреним.

Якщо колись фронт і API опиняться на одному домені (`app.example.com` +
`api.example.com`) — повернути `lax`: це той самий сайт, cookie ходитиме, а CSRF-захист
браузера повернеться безкоштовно.

### 4.5. Змінні середовища сервісу `web`

| Змінна                  | Значення                          | Секрет? |
| ----------------------- | --------------------------------- | ------- |
| `VITE_API_URL`          | `https://<API_DOMAIN>/api/v1`     | ні      |
| `VITE_GOOGLE_CLIENT_ID` | Client ID з §2                    | ні      |
| `VITE_DEV_LOGIN_ENABLED`| `true`                            | ні      |

> **Не забути суфікс `/api/v1`.** У API глобальний префікс `api/v1`
> (`apps/api/src/main.ts`), а клієнт додає до `VITE_API_URL` лише шлях ресурсу.

#### ⚠️ `VITE_*` — це build-time, а не runtime

Vite **вшиває** `VITE_*` у бандл як рядкові літерали на етапі збірки. Перевірено на
реальній збірці образу: обидва значення знайдено як літерали в `dist/assets/*`, а
`import.meta.env` у зібраних ассетах не лишилося **жодного** входження.

`apps/web/Dockerfile` оголошує їх як `ARG` і піднімає в `ENV` перед `vite build` —
Railway передає змінні сервіса білдеру, але підхоплюються тільки явно оголошені `ARG`.

Наслідок, який ламає найчастіше: **зміна `VITE_API_URL` нічого не робить, доки не буде
повторної збірки.** Railway на зміну змінної передеплоює сам, але «Redeploy» з кешу
нове значення в бандл не занесе.

### 4.6. Перший деплой і seed

У логах сервіса `api` має зʼявитися послідовно:

```
Applying migration `20260828175440_init`
Running seed command `tsx prisma/seed.ts` ...
[seed] all invariants passed — ...
Nest application successfully started
```

**Одразу після успішного першого деплою видалити змінну `SEED_ON_BOOT`**
(або поставити `false`) і зробити redeploy.

> **Чому це критично.** `prisma/seed.ts` починається з `deleteMany()` по всіх таблицях —
> він **витирає базу** перед заповненням. Якщо лишити `SEED_ON_BOOT=true`, кожен рестарт,
> кожен redeploy і кожен автоматичний перезапуск після падіння знищать усі дані.
> Тому seed зроблено **явно опційним**, а не автоматичним: контейнер за замовчуванням
> виконує лише `prisma migrate deploy` (ідемпотентно) і стартує сервер.

Перевірено локально: рестарт контейнера без `SEED_ON_BOOT` не запускає seed
(`Running seed command` у логах відсутній), а вручну змінений рядок у БД переживає рестарт.

---

## 5. Домени

Для кожного з сервісів `api` і `web`: **Settings** → **Networking** → **Generate Domain**.
Отримаємо щось на кшталт `freitty-api-production.up.railway.app` і
`freitty-web-production.up.railway.app`. Записати обидва.

```bash
curl https://<API_DOMAIN>/api/v1/health
# очікуємо: {"status":"ok","db":"up"}
```

---

## 6. Пастка порядку: CORS ↔ домен фронту

Залежність циклічна лише на вигляд, розривається у три проходи:

| #   | Де    | Дія                                                            | Що стає відомим |
| --- | ----- | -------------------------------------------------------------- | --------------- |
| 1   | `api` | деплой із тимчасовим `CORS_ORIGINS` → Generate Domain           | домен API       |
| 2   | `web` | деплой із `VITE_API_URL` = домен API → Generate Domain          | домен фронту    |
| 3   | `api` | `CORS_ORIGINS` і `PUBLIC_WEB_ORIGIN` = домен фронту → redeploy  | —               |
| 4   | Google | домен фронту в **Authorized JavaScript origins** і **Authorized domains** | — |

Крок 3 детально:

```
CORS_ORIGINS=https://freitty-web-production.up.railway.app
```

Вимоги до значення (усе це — реальні причини падінь):

- **без слеша в кінці** — `https://foo.up.railway.app/` не збігається з Origin браузера;
- **саме `https://`**, не `http://` — під `COOKIE_SAMESITE=none` API з не-HTTPS записом
  у списку взагалі не стартує;
- лише схема + хост, **без шляху**;
- кілька доменів — через кому, пробіли після коми не обовʼязкові
  (`env.schema.ts` робить `.trim()`).

Разом із `CORS_ORIGINS` виставити **`PUBLIC_WEB_ORIGIN`** — тим самим доменом:

```
PUBLIC_WEB_ORIGIN=https://freitty-web-production.up.railway.app
```

> Це база для публічних share-лінків (`POST /orders/:number/share` повертає
> `<origin>/share/<token>`). Раніше `webOrigin()` брав **перший** елемент
> `CORS_ORIGINS`, тож порядок у whitelist тихо вирішував, куди вестимуть лінки на
> проді: з `http://localhost:5173` на першому місці всі share-посилання вели на
> localhost. Тепер порядок у `CORS_ORIGINS` ні на що не впливає — але якщо
> `PUBLIC_WEB_ORIGIN` лишити порожнім, старий fallback на перший елемент
> повертається (це навмисно: локально `pnpm dev` має працювати без зайвої змінної).
> Слеш у кінці зайвий, але не шкодить — сервер його зрізає.

Крок 4 детально — у Google Console, для того самого клієнта з §2:

- **Clients** → **Authorized JavaScript origins** → додати
  `https://freitty-web-production.up.railway.app` (localhost лишити, щоб не зламати
  локальну розробку);
- **Branding** → **Authorized domains** → додати `freitty-web-production.up.railway.app`
  — без схеми, без слеша, без шляху.

Для `*.up.railway.app` верифікація в Search Console не потрібна: `up.railway.app` у
списку публічних суфіксів, тож піддомен вважається окремим top private domain. Для
власного домену (`app.freitty.com`) володіння доведеться підтвердити.

Preview-деплої з окремими доменами треба дописувати в `CORS_ORIGINS` явно:
порівняння за точним збігом, вайлдкарди не підтримуються.

---

## 7. Smoke-перевірка після деплою

Виконати **по порядку**. Підставити свої домени.

```bash
API=https://<API_DOMAIN>
WEB=https://<WEB_DOMAIN>
```

**1. Health бекенду**

```bash
curl -s $API/api/v1/health
# очікуємо: {"status":"ok","db":"up"}
```

**2. Дані є (seed відпрацював)**

Пункти 2–4 вимагають `AUTH_DEV_LOGIN_ENABLED=true` — Google ID-токен із `curl` не
отримати. Після них прапорець перемикається на `false` (§4.4).

```bash
TOKEN=$(curl -s -X POST $API/api/v1/auth/dev-login \
  -H 'Content-Type: application/json' \
  -d '{"email":"user1@freitty.demo"}' | grep -o '"accessToken":"[^"]*"' | cut -d'"' -f4)
echo "${TOKEN:0:20}..."   # не порожньо
```

**3. Автентифікований запит**

```bash
curl -s $API/api/v1/users/me -H "Authorization: Bearer $TOKEN"
# очікуємо роль ADMIN і companyName
```

**4. Захист працює**

```bash
curl -s -o /dev/null -w '%{http_code}\n' $API/api/v1/orders
# очікуємо: 401
```

**5. CORS із реального origin фронту**

```bash
curl -s -o /dev/null -D - -X OPTIONS $API/api/v1/orders \
  -H "Origin: $WEB" -H 'Access-Control-Request-Method: GET' \
  | grep -i 'access-control-allow-origin'
# очікуємо: access-control-allow-origin: https://<WEB_DOMAIN>
```

Порожній результат = `CORS_ORIGINS` не збігається. Повернутись до §6.

**6. Dev-login відповідає** (на демо-деплої прапорець `true`):

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST $API/api/v1/auth/dev-login \
  -H 'Content-Type: application/json' -d '{"email":"user1@freitty.demo"}'
# очікуємо: 201, а з AUTH_DEV_LOGIN_ENABLED=false — 404
```

**7. У браузері** (це те, що показуємо на демо):

- [ ] `$WEB` відкривається, редіректить на логін;
- [ ] на екрані логіна є **кнопка Google** (немає = `VITE_GOOGLE_CLIENT_ID` не потрапив
      у збірку, див. §4.5) і під нею форма з полем Email (немає = те саме з
      `VITE_DEV_LOGIN_ENABLED`);
- [ ] вхід під Google-акаунтом зі списку Test users проходить;
- [ ] вхід формою за `user1@freitty.demo` проходить і дає роль `ADMIN`;
- [ ] дашборд малює цифри (не порожні картки, не спінер назавжди);
- [ ] список ордерів не порожній;
- [ ] відкривається деталь ордера, напр. `FR001676`;
- [ ] **перезавантажити сторінку деталі по прямому URL** — має відкритись, не 404
      (перевірка SPA-fallback із `serve -s`);
- [ ] **F5 на будь-якій сторінці не викидає на логін** — це перевірка
      `COOKIE_SAMESITE=none` (§4.4.1);
- [ ] share-лінк веде на домен Railway, не на localhost;
- [ ] у DevTools → Network запити йдуть на домен API, **не** на `localhost:3001`;
- [ ] у DevTools → Console немає CORS-помилок.

### 7.1. Роль після першого входу Google

Реального gmail у сіді немає (там `user1@freitty.demo` … `user6@freitty.demo`), тож
перший вхід створює **нового** користувача з роллю `DISPATCHER`
(`auth.service.ts`, `findOrCreateGoogleUser`). Щоб демонструвати адмінські екрани:

- або підняти роль у базі:
  `UPDATE "User" SET role='ADMIN' WHERE email='<твій gmail>';`
- або **до** першого seed підмінити email першого юзера (він `ADMIN`) у
  `apps/api/prisma/seed/reference-data.ts` на свій — тоді Google-акаунт прив'яжеться
  до готового ADMIN з усією історією замовлень (`findOrCreateGoogleUser` лінкує за
  email), що для демо виглядає краще за порожнього нового користувача.

---

## 8. Rollback

**Будь-який сервіс.** Deployments → попередній успішний → **Redeploy**.

**Зміна лише змінної середовища.** Повернути старе значення — Railway передеплоїть сам.
Для сервіса `web` памʼятати: `VITE_*` вимагають повної перезбірки, не рестарту.

**Дані зіпсовано / БД порожня.** Виставити `SEED_ON_BOOT=true`, redeploy, дочекатися
`[seed] all invariants passed`, **одразу прибрати змінну** і зробити ще один redeploy.
Це повне перезаливання демо-даних, а не відновлення — усе, що було введено руками,
буде втрачено.

---

## 9. Куди дивитись, коли зламалось

| Симптом                                             | Найімовірніша причина                                  | Де перевіряти                                                               |
| --------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------- |
| Сервіс `web` збирає API-шний Dockerfile             | не заданий config-as-code path                         | §4.3 — `railway.web.json`                                                    |
| Railway healthcheck фейлиться, деплой крутиться     | сервер не піднявся                                     | Deploy Logs: шукати stacktrace після `prisma migrate deploy`                |
| `Invalid environment variables:` у логах            | не задано `DATABASE_URL` або `JWT_SECRET`              | Variables сервісу API; `apps/api/src/config/env.schema.ts` — джерело правди |
| API не стартує, скарга на `CORS_ORIGINS`            | `COOKIE_SAMESITE=none` + не-HTTPS запис у списку       | §4.4.1 — це навмисна відмова стартувати                                     |
| `Cannot resolve environment variable: DATABASE_URL` | `DATABASE_URL` не проставлено як reference на Postgres | §4.4                                                                        |
| `ENOENT: no such file or directory, open '.env'`    | збірка без `.env`-заглушки                             | `apps/api/Dockerfile` робить `touch apps/api/.env`; не прибирати цей рядок  |
| Фронт вантажиться, але всі запити падають з CORS    | `CORS_ORIGINS` ≠ домен фронту (слеш, схема)            | §6                                                                          |
| Фронт стукає в `localhost:3001`                     | `VITE_API_URL` не був заданий **на момент збірки**     | §4.5, повна перезбірка                                                      |
| На логіні форма Email замість кнопки Google         | `VITE_GOOGLE_CLIENT_ID` порожній у збірці              | §4.5                                                                        |
| Google: `origin_mismatch`                           | домен фронту не в Authorized JavaScript origins        | §6, крок 4; зміни підхоплюються не миттєво                                  |
| Google: `Access blocked` / `app not verified`       | акаунт не в Test users, або застосунок не опублікований | §2, крок 2                                                                  |
| `Google token verification failed` (401)            | `GOOGLE_CLIENT_ID` в API ≠ `VITE_GOOGLE_CLIENT_ID`     | §4.4 і §4.5 — має бути дослівно той самий рядок                             |
| Після F5 щоразу викидає на логін                    | `COOKIE_SAMESITE` не `none`                            | §4.4.1                                                                      |
| `404` при перезавантаженні вкладеного маршруту      | не спрацював SPA-fallback                              | `apps/web/Dockerfile`, прапорець `-s` у `serve`                             |
| Дані зникли після рестарту                          | лишився `SEED_ON_BOOT=true`                            | §4.6                                                                        |
| Share-лінк веде на `localhost:5173`                 | не задано `PUBLIC_WEB_ORIGIN` (fallback на перший `CORS_ORIGINS`) | §6                                               |
| `401` одразу після логіну                           | різні `JWT_SECRET` між деплоями                        | Variables; після зміни секрету старі токени невалідні — перелогінитись      |
| Усе раптом зупинилось                               | вичерпано тріал-кредит                                 | Workspace → Usage, §1.1                                                     |

Логи: Railway → сервіс → **Deploy Logs** (збірка) і **Logs** (рантайм).

---

## 10. Після успішного деплою

Вставити живі посилання в `README.md` (цього вимагає `docs/plans/status.md` §5, п.1):

```
Web: https://<WEB_DOMAIN>
API: https://<API_DOMAIN>/api/v1
API docs (Swagger): https://<API_DOMAIN>/api/docs
```

Демо-вхід — через Google під акаунтом зі списку Test users. Щоб показати RBAC на двох
ролях, знадобиться два Google-акаунти (обидва в Test users) з ролями `ADMIN` і
`DISPATCHER`, виставленими в базі за §7.1.
