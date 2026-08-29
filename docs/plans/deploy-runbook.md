# Deploy runbook — Freitty Client Cabinet

> Закриває пункт ТЗ «задеплоїти, має відкриватися за посиланням»
> (`docs/plans/status.md` §1, рядок 9 — головний невиконаний пункт).
>
> Порядок кроків **має значення**: домен Vercel невідомий до першого деплою фронту,
> але потрібен бекенду в `CORS_ORIGINS`. Розділ 5 описує, як це розвʼязати.
>
> Усі команди, назви та значення змінних — дослівно англійською, копіювати як є.

---

## 0. Що вже перевірено локально

Щоб не гадати на живому деплої, образ API зібрано й запущено локально проти справжнього
Postgres перед написанням цього документа:

- `docker build -f apps/api/Dockerfile -t freitty-api:polish .` — успішно;
- контейнер стартує, `prisma migrate deploy` застосовує `20260828175440_init`,
  `prisma db seed` заповнює БД (`[seed] all invariants passed`);
- `GET /api/v1/health` → `{"status":"ok","db":"up"}`;
- `POST /auth/dev-login` → `GET /users/me` з Bearer-токеном → `200`, роль `ADMIN`;
- без токена `GET /orders` → `401`;
- `GET /orders/pipeline` → `200`; `GET /orders/:number/bol.pdf` → `200`, справжній `%PDF-1.7`;
- `POST /orders/:number/share` → лінк, `GET /orders/shared/:token` без авторизації → `200`;
- CORS preflight з домену фронту → `access-control-allow-origin` з цим доменом;
- рестарт **без** `SEED_ON_BOOT` seed не запускає, дані переживають рестарт.

Тобто конфіги нижче не теоретичні — саме ця збірка працює.

---

## 1. Передумови

| Потрібно                  | Навіщо                                   |
| ------------------------- | ---------------------------------------- |
| Акаунт GitHub             | Railway і Vercel деплоять із репозиторію |
| Акаунт Railway            | API + Postgres                           |
| Акаунт Vercel             | SPA-фронтенд                             |
| `git`, `openssl` локально | пуш і генерація `JWT_SECRET`             |

`gh` CLI **не** використовуємо — він не автентифікований. Усі дії в UI GitHub/Railway/Vercel
через браузер.

---

## 2. Репозиторій на GitHub

Зараз у репозиторія немає remote. Створюємо його вручну.

1. Відкрити <https://github.com/new>, створити **порожній приватний** репозиторій
   (без README, без `.gitignore`, без ліцензії — інакше історія розійдеться).
2. Локально додати remote і запушити гілку:

```bash
cd /home/dev/projects/freitty-client-cabinet
git remote add origin git@github.com:<ORG>/<REPO>.git
git push -u origin feat/client-cabinet
```

3. Якщо треба, щоб гілка стала основною — відкрити в браузері:

```
https://github.com/<ORG>/<REPO>/compare/main...feat/client-cabinet?expand=1
```

і змержити PR через UI.

> Railway і Vercel уміють деплоїти з будь-якої гілки — мержити в `main` не обовʼязково,
> достатньо вказати `feat/client-cabinet` як production-гілку в обох сервісах.

---

## 3. Railway — API + Postgres

### 3.1. Проєкт і база

1. <https://railway.app> → **New Project** → **Deploy from GitHub repo** → обрати репозиторій.
2. У проєкті: **New** → **Database** → **Add PostgreSQL**. Railway підніме інстанс
   і створить змінну `DATABASE_URL` у сервісі бази.

### 3.2. Сервіс API

3. У тому ж проєкті: **New** → **GitHub Repo** → той самий репозиторій.
4. **Settings** сервісу:
   - **Branch**: `feat/client-cabinet` (або `main`, якщо змержили);
   - **Root Directory**: `/` — **не** `apps/api`. Dockerfile збирає з кореня монорепи,
     бо йому потрібні `pnpm-lock.yaml`, `pnpm-workspace.yaml` і `packages/contracts`;
   - **Builder**: `Dockerfile`, шлях `apps/api/Dockerfile`.

   Ці ж значення вже лежать у `railway.json` у корені, тож Railway підхопить їх сам —
   перевірити варто лише Root Directory.

5. **Healthcheck** (уже в `railway.json`): шлях `/api/v1/health`, timeout `300`.
   300 секунд, а не 120, бо перший деплой додатково виконує seed до старту сервера.

### 3.3. Змінні середовища сервісу API

**Variables** → додати. Колонка «звідки» важлива: не всі значення вводяться руками.

| Змінна                   | Значення                               | Звідки                                                                 | Секрет?             |
| ------------------------ | -------------------------------------- | ---------------------------------------------------------------------- | ------------------- |
| `DATABASE_URL`           | `${{Postgres.DATABASE_URL}}`           | reference-змінна Railway на сервіс Postgres, не копіювати рядок руками | так                 |
| `PORT`                   | `3001`                                 | вводимо явно; збігається з `EXPOSE 3001` у Dockerfile                  | ні                  |
| `JWT_SECRET`             | згенерувати: `openssl rand -base64 32` | генеруємо локально, вставляємо                                         | **так**             |
| `JWT_ACCESS_TTL`         | `15m`                                  | дефолт зі схеми                                                        | ні                  |
| `REFRESH_TTL_DAYS`       | `30`                                   | дефолт зі схеми                                                        | ні                  |
| `GOOGLE_CLIENT_ID`       | порожньо                               | Google-клієнта для цього середовища немає                              | ні                  |
| `AUTH_DEV_LOGIN_ENABLED` | `true`                                 | вводимо явно                                                           | ні (але див. нижче) |
| `CORS_ORIGINS`           | тимчасово `https://example.com`        | справжній домен Vercel підставимо в §5                                 | ні                  |
| `PUBLIC_WEB_ORIGIN`      | тимчасово `https://example.com`        | той самий домен Vercel, підставимо в §5; база для share-лінків          | ні                  |
| `COOKIE_SAMESITE`        | `none`                                 | домен Vercel і домен Railway — різні сайти, див. §3.3.1                | ні                  |
| `NODE_ENV`               | `production`                           | вводимо явно                                                           | ні                  |
| `SEED_ON_BOOT`           | `true` **лише на перший деплой**       | вводимо явно, потім видаляємо (§3.4)                                   | ні                  |

Про `AUTH_DEV_LOGIN_ENABLED=true`: це свідоме рішення для демо. Google client ID у цьому
середовищі недоступний (`docs/plans/domain-and-api-spec.md` §8), тому dev-login — єдиний
спосіб зайти. Він дозволяє автентифікуватись як будь-який seed-користувач **без пароля**.
Для демо це прийнятно; для реального продакшену — вимкнути (`false`) і покластися на Google.

`JWT_SECRET` — єдиний справжній секрет, який вводиться руками. Не комітити його в репозиторій,
не класти в `.env.example`.

### 3.3.1. Чому `COOKIE_SAMESITE=none` тут обовʼязковий

`*.vercel.app` і `*.up.railway.app` — різні registrable-домени, тобто для браузера **різні
сайти**. Refresh-токен живе в cookie з `SameSite`, а фронт ходить по нього через
`fetch(..., { credentials: 'include' })` (`apps/web/src/lib/api-client.ts`). Під `lax`
браузер таку cookie в cross-site запит **не кладе взагалі**: silent refresh на маунті
завжди падає, після кожного F5 видно екран логіна, а через 15 хвилин (час життя
access-токена) сесія обривається посеред перегляду.

Локально проблеми немає — `localhost:5173` і `localhost:3001` це один сайт, тому дефолт
у `.env.example` лишається `lax`.

Що `none` за собою тягне і що з цим зроблено:

- **Cookie стає `Secure` автоматично.** Браузери відкидають `SameSite=None` без `Secure`,
  тому `secure` тепер виводиться з політики, а не лише з `NODE_ENV`
  (`auth.controller.ts`). На Railway HTTPS є з коробки.
- **Зникає CSRF-захист, який давав `lax`.** Він стосується рівно двох маршрутів —
  `POST /auth/refresh` і `POST /auth/logout`: тільки їх автентифікує сама cookie, решта
  API вимагає `Authorization: Bearer` (`common/guards/auth.guard.ts`), а такий заголовок
  чужий сайт підставити не може. Ці два маршрути тепер звіряють заголовок `Origin` зі
  списком `CORS_ORIGINS` і віддають `403` на чужий. Перевірка вмикається разом із `none`
  і не заважає ні `curl`, ні тестам — вони `Origin` не шлють.
- **`CORS_ORIGINS` стає периметром безпеки.** Тому при `COOKIE_SAMESITE=none` API **не
  стартує**, якщо в списку є не-HTTPS запис або `*` (`config/env.schema.ts`): краще впасти
  на деплої, ніж роздавати сесійну cookie кому завгодно. `http://localhost` лишається
  винятком — браузери вважають loopback довіреним.

Якщо колись фронт і API опиняться на одному домені (`app.example.com` +
`api.example.com`) — повернути `lax`: це той самий сайт, cookie ходитиме, а CSRF-захист
браузера повернеться безкоштовно.

### 3.4. Перший деплой і seed

6. **Deploy**. У логах має зʼявитися послідовно:

```
Applying migration `20260828175440_init`
Running seed command `tsx prisma/seed.ts` ...
[seed] all invariants passed — ...
Nest application successfully started
```

7. **Одразу після успішного першого деплою видалити змінну `SEED_ON_BOOT`**
   (або поставити `false`) і зробити redeploy.

> **Чому це критично.** `prisma/seed.ts` починається з `deleteMany()` по всіх таблицях —
> він **витирає базу** перед заповненням. Якщо лишити `SEED_ON_BOOT=true`, кожен рестарт,
> кожен redeploy і кожен автоматичний перезапуск після падіння знищать усі дані.
> Тому seed зроблено **явно опційним**, а не автоматичним: контейнер за замовчуванням
> виконує лише `prisma migrate deploy` (ідемпотентно) і стартує сервер.

Перевірено локально: рестарт контейнера без `SEED_ON_BOOT` не запускає seed
(`Running seed command` у логах відсутній), а вручну змінений рядок у БД переживає рестарт.

### 3.5. Домен API

8. **Settings** → **Networking** → **Generate Domain**. Отримаємо щось на кшталт
   `freitty-api-production.up.railway.app`. Записати — знадобиться в §4.
9. Перевірити:

```bash
curl https://<RAILWAY_DOMAIN>/api/v1/health
# очікуємо: {"status":"ok","db":"up"}
```

---

## 4. Vercel — фронтенд

1. <https://vercel.com/new> → **Import Git Repository** → той самий репозиторій.
2. **Root Directory**: `apps/web`.
3. Увімкнути **Include source files outside of the Root Directory in the Build Step**.
   Без цього збірка впаде: `apps/web/vercel.json` робить `cd ../..`, бо pnpm-воркспейс
   і `@freitty/contracts` лежать вище за рівнем.
4. Build-налаштування Vercel підтягне з `apps/web/vercel.json` — переписувати в UI не треба:

```json
"installCommand": "cd ../.. && pnpm install --frozen-lockfile"
"buildCommand":   "cd ../.. && pnpm --filter @freitty/contracts build && pnpm --filter @freitty/web build"
"outputDirectory": "dist"
```

`outputDirectory` — відносно Root Directory, тобто `apps/web/dist`. Це саме те, що
кладе `vite build` (перевірено: на виході `dist/index.html` + `dist/assets/*`).
`rewrites` у тому ж файлі віддають `index.html` на будь-який шлях — без цього
пряме відкриття `/orders/FR001676` дало б 404 на статиці.

5. **Environment Variables** (Production + Preview):

| Змінна                  | Значення                          | Секрет? |
| ----------------------- | --------------------------------- | ------- |
| `VITE_API_URL`          | `https://<RAILWAY_DOMAIN>/api/v1` | ні      |
| `VITE_GOOGLE_CLIENT_ID` | порожньо                          | ні      |

> **Не забути суфікс `/api/v1`.** У API глобальний префікс `api/v1`
> (`apps/api/src/main.ts`), а клієнт додає до `VITE_API_URL` лише шлях ресурсу.

6. **Deploy**. Записати виданий домен, напр. `freitty-client-cabinet.vercel.app`.

### ⚠️ `VITE_*` — це build-time, а не runtime

Vite **вшиває** `VITE_*` у бандл як рядкові літерали на етапі збірки. Перевірено на
реальній збірці: заданий URL знайдено як літерал у чотирьох чанках, а `import.meta.env`
у зібраних ассетах не лишилося **жодного** входження.

Наслідок, який ламає найчастіше: **зміна `VITE_API_URL` у Vercel UI нічого не робить,
доки не буде повторної збірки.** Не рестарт, не «redeploy from cache» — саме rebuild
(**Deployments** → **Redeploy** → зняти галочку _Use existing Build Cache_).

---

## 5. Пастка порядку: CORS ↔ домен Vercel

Залежність циклічна лише на вигляд, розривається у три проходи:

| #   | Де      | Дія                                        | Що стає відомим |
| --- | ------- | ------------------------------------------ | --------------- |
| 1   | Railway | деплой API з тимчасовим `CORS_ORIGINS`     | домен API       |
| 2   | Vercel  | деплой фронту з `VITE_API_URL` = домен API | домен фронту    |
| 3   | Railway | `CORS_ORIGINS` і `PUBLIC_WEB_ORIGIN` = домен фронту → redeploy | —          |

Крок 3 детально:

```
CORS_ORIGINS=https://freitty-client-cabinet.vercel.app
```

Вимоги до значення (усе це — реальні причини падінь):

- **без слеша в кінці** — `https://foo.vercel.app/` не збігається з Origin браузера;
- **саме `https://`**, не `http://`;
- лише схема + хост, **без шляху**;
- кілька доменів — через кому, пробіли після коми не обовʼязкові
  (`main.ts` робить `.trim()`), напр.:
  `https://freitty-client-cabinet.vercel.app,http://localhost:5173`.

Разом із `CORS_ORIGINS` виставити **`PUBLIC_WEB_ORIGIN`** — тим самим доменом:

```
PUBLIC_WEB_ORIGIN=https://freitty-client-cabinet.vercel.app
```

> Це база для публічних share-лінків (`POST /orders/:number/share` повертає
> `<origin>/share/<token>`). Раніше `webOrigin()` брав **перший** елемент
> `CORS_ORIGINS`, тож порядок у whitelist тихо вирішував, куди вестимуть лінки на
> проді: з `http://localhost:5173` на першому місці всі share-посилання вели на
> localhost. Тепер порядок у `CORS_ORIGINS` ні на що не впливає — але якщо
> `PUBLIC_WEB_ORIGIN` лишити порожнім, старий fallback на перший елемент
> повертається (це навмисно: локально `pnpm dev` має працювати без зайвої змінної).
> Слеш у кінці зайвий, але не шкодить — сервер його зрізає.

Якщо потрібні ще й preview-деплої Vercel (домени виду `*-git-*.vercel.app`) — їх треба
дописати явно: `CORS_ORIGINS` порівнюється за точним збігом, вайлдкарди не підтримуються.

Після зміни змінної Railway передеплоїть сервіс автоматично; дочекатися healthcheck.

---

## 6. Smoke-перевірка після деплою

Виконати **по порядку**. Підставити свої домени.

```bash
API=https://<RAILWAY_DOMAIN>
WEB=https://<VERCEL_DOMAIN>
```

**1. Health бекенду**

```bash
curl -s $API/api/v1/health
# очікуємо: {"status":"ok","db":"up"}
```

**2. Дані є (seed відпрацював)**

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
# очікуємо: access-control-allow-origin: https://<VERCEL_DOMAIN>
```

Порожній результат = `CORS_ORIGINS` не збігається. Повернутись до §5.

**6. У браузері** (це те, що показуємо на демо):

- [ ] `$WEB` відкривається, редіректить на логін;
- [ ] dev-login як `user1@freitty.demo` пускає всередину;
- [ ] дашборд малює цифри (не порожні картки, не спінер назавжди);
- [ ] список ордерів не порожній;
- [ ] відкривається деталь ордера, напр. `FR001676`;
- [ ] **перезавантажити сторінку деталі по прямому URL** — має відкритись, не 404
      (перевірка SPA-rewrite із §4);
- [ ] у DevTools → Network запити йдуть на домен Railway, **не** на `localhost:3001`
      (якщо на localhost — `VITE_API_URL` не потрапив у збірку, див. §4);
- [ ] у DevTools → Console немає CORS-помилок.

---

## 7. Rollback

**Фронтенд (Vercel).** Deployments → обрати попередній успішний → **Promote to Production**
(миттєво, без перезбірки).

**Бекенд (Railway).** Deployments → попередній успішний → **Redeploy**.

**Зміна лише змінної середовища.** Повернути старе значення — Railway передеплоїть сам.
Для Vercel памʼятати: `VITE_*` вимагають rebuild без кешу.

**Дані зіпсовано / БД порожня.** Виставити `SEED_ON_BOOT=true`, redeploy, дочекатися
`[seed] all invariants passed`, **одразу прибрати змінну** і зробити ще один redeploy.
Це повне перезаливання демо-даних, а не відновлення — усе, що було введено руками,
буде втрачено.

---

## 8. Куди дивитись, коли зламалось

| Симптом                                             | Найімовірніша причина                                  | Де перевіряти                                                               |
| --------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------- |
| Railway healthcheck фейлиться, деплой крутиться     | сервер не піднявся                                     | Deploy Logs: шукати stacktrace після `prisma migrate deploy`                |
| `Invalid environment variables:` у логах            | не задано `DATABASE_URL` або `JWT_SECRET`              | Variables сервісу API; `apps/api/src/config/env.schema.ts` — джерело правди |
| `Cannot resolve environment variable: DATABASE_URL` | `DATABASE_URL` не проставлено як reference на Postgres | §3.3                                                                        |
| `ENOENT: no such file or directory, open '.env'`    | збірка без `.env`-заглушки                             | Dockerfile робить `touch apps/api/.env`; не прибирати цей рядок             |
| Фронт вантажиться, але всі запити падають з CORS    | `CORS_ORIGINS` ≠ домен Vercel (слеш, схема)            | §5                                                                          |
| Фронт стукає в `localhost:3001`                     | `VITE_API_URL` не був заданий **на момент збірки**     | §4, rebuild без кешу                                                        |
| `404` при перезавантаженні вкладеного маршруту      | не спрацював SPA-rewrite                               | `apps/web/vercel.json`, `outputDirectory`                                   |
| Дані зникли після рестарту                          | лишився `SEED_ON_BOOT=true`                            | §3.4                                                                        |
| Share-лінк веде на `localhost:5173`                 | не задано `PUBLIC_WEB_ORIGIN` (fallback на перший `CORS_ORIGINS`) | §5                                               |
| `401` одразу після логіну                           | різні `JWT_SECRET` між деплоями                        | Variables; після зміни секрету старі токени невалідні — перелогінитись      |

Логи: Railway → сервіс → **Deploy Logs** (збірка) і **Logs** (рантайм);
Vercel → deployment → **Building** і **Functions/Edge** (для статики — переважно Building).

---

## 9. Після успішного деплою

Вставити живі посилання в `README.md` (цього вимагає `docs/plans/status.md` §5, п.1):

```
Web: https://<VERCEL_DOMAIN>
API: https://<RAILWAY_DOMAIN>/api/v1
API docs (Swagger): https://<RAILWAY_DOMAIN>/api/docs
```

Демо-логін для презентації: `user1@freitty.demo` (роль `ADMIN`, бачить усі дії),
`user2@freitty.demo` (роль `DISPATCHER`, частина дій прихована — зручно показати RBAC).
