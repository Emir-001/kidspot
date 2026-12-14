# KidSpot — MVP skeleton

[![CI](https://github.com/Emir-001/kidspot/actions/workflows/ci.yml/badge.svg)](https://github.com/Emir-001/kidspot/actions/workflows/ci.yml)

Kid-friendly venues discovery platform. This repository is the **Phase 1 MVP
foundation** from the roadmap in `vault_obs/web.md`: working backend, database
schema and a Flutter client shell — not yet a launched product.

```
kidspot/
├── apps/mobile/              Flutter client (iOS / Android)
├── apps/web/                 Next.js website (dev server on :3001)
├── packages/shared-types/    API contract types shared across the repo
├── services/api/             NestJS REST API + PostgreSQL/PostGIS
└── infrastructure/           docker-compose: postgres, redis, meilisearch
```

## What works today

API rows marked ✅ were exercised end-to-end with `curl` against the API
running on PostGIS 16 (docker compose) on 2026-11-11 — not just type-checked.
District, age-range filter, `sort`, category ratings, rate limiting and the
helpful-vote 404 were added and exercised the same way on 2026-11-12.

| Area | Status |
|---|---|
| Database schema + migrations 001–015, each reverted and re-applied (CI `api-db` job) | ✅ |
| Demo seed: 43 venues in İstanbul, Ankara, İzmir, London, Berlin (with districts) + 25 reviews | ✅ |
| Venue list: geo radius + distance sort, age / age range, type, price, city, open-now (per-venue timezone) filters | ✅ |
| Venue detail by UUID **or slug**, with hours, photos, district and category ratings | ✅ |
| Rate limiting (`@nestjs/throttler`, per IP, in memory) → 429 | ✅ |
| Cities list with venue counts (for the website) | ✅ |
| Website waitlist with mandatory KVKK/GDPR consent | ✅ |
| Full-text search (Postgres FTS, Meilisearch-compatible contract) | ✅ |
| Reviews: create / list / delete / helpful / report, rating aggregates via trigger | ✅ |
| Auth guard: dev bypass (`x-dev-user-id`) | ✅ |
| Auth guard: Supabase JWT verification (HS256 or JWKS by `alg`, `aud` + `iss` checked) | ✅ against the local Supabase stack — `services/api/scripts/e2e-auth-review.mjs`, `e2e-moderation.mjs`, `e2e-concurrency.mjs` |
| Profile, `/auth/sync`, GDPR export, soft-delete request | ✅ |
| Flutter: theme, API client, venue list + search | ✅ |
| Flutter: map view, Supabase login, onboarding, push | ⬜ next |
| Redis-backed rate limiting (multi-instance), Meilisearch indexer, S3/R2 uploads | ⬜ next (containers start, the API does not use them yet) |
| Venue photos in the seed | ⬜ none — `photoUrl` is `null` for every seeded venue |
| API unit tests (jest + ts-jest, incl. an HTTP-level 429 test) | ✅ 40 suites, 435 tests — `npm test --workspace @kidspot/api` |
| Web unit tests (vitest + Testing Library) | ✅ 27 files, 320 tests — `npm test --workspace @kidspot/web` |
| Concurrency: 5 race scenarios × 5 iterations, rating race 20 × 20 (local stack) | ✅ `services/api/scripts/e2e-concurrency.mjs`, `race-rating.mjs` |
| Body validation: explicit `null` on NOT NULL fields and non-numeric number input → 400 (local stack, 11 checks) | ✅ `services/api/scripts/e2e-validation.mjs` |
| Real Supabase sign-in, 18+ onboarding, reviews + photo upload (local stack) | ✅ `services/api/scripts/e2e-auth-review.mjs` |

## Quick start

### 1. Infrastructure

Start Docker Desktop first (the daemon must be running — `docker info` should
print a `Server Version`), then:

```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

This starts PostGIS on `5432`, Redis on `6379` and Meilisearch on `7700`.

### 2. API

```bash
cp services/api/.env.example services/api/.env
npm install            # from the repo root (npm workspaces)
npm run db:migrate     # applies services/api/src/database/migrations/*.sql
npm run db:seed        # idempotent; safe to re-run
npm run api:dev        # nest --watch on http://localhost:3000/api/v1
```

Health check: `GET http://localhost:3000/api/v1/health`

`npm run db:revert` rolls back the most recent migration (one per call).
Reverting `006_waitlist` drops every collected waitlist signup; reverting
`007_venue_district` drops `venues.district` (seeded values come back with
`npm run db:seed`).

CORS allows the origins in `CORS_ORIGINS`; the example file includes
`http://localhost:3001` (the web dev server).

### Local demo accounts

With the local Supabase stack running (`npx supabase start`) and
`SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` set in `services/api/.env`,
`npm run db:seed` also creates confirmed Supabase auth users for two seeded
profiles (same id as the `users` row), so they can sign in on the web app:

| Role | Email | Password |
|---|---|---|
| Parent | `elif@kidspot.dev` | `KidSpotParent1` |
| Admin | `admin@kidspot.dev` | `KidSpotAdmin1` |

These are **local test values only**. The seed creates them only together with
the demo users (`SEED_DEMO_USERS`, on by default for a local database) and only
against a local Supabase URL unless `--allow-remote` is passed. Re-running the
seed resets these two passwords to the values above. The other seeded
profiles (owner, other parents) have no auth user and cannot sign in.

### 3. Mobile

```bash
cd apps/mobile
flutter create . --org com.kidspot --project-name kidspot_mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```

## API surface (v1)

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | — | Liveness + DB latency |
| GET | `/health/ready` | — | Readiness: DB + Supabase auth (when `SUPABASE_URL` is set), 2 s timeout each; `503` if any fails |
| POST | `/auth/sync` | ✅ | Onboarding after Supabase sign-in: 18+ gate + consents → 200 `User`; under 18 → 403 `age_restricted` |
| GET | `/users/me` | ✅ | Current profile incl. `onboarded`; no profile → 404 `profile_incomplete` |
| GET | `/users/me/reviews` | ✅ | Caller's reviews in every status (+ `venueName`, `venueSlug`), paginated |
| PATCH | `/users/me` | ✅ | Display name / locale |
| DELETE | `/users/me` | ✅ | GDPR erasure: reviews hidden (`removed`) + photos and Supabase auth user deleted now; profile soft-deleted + 30-day purge |
| GET | `/users/me/export` | ✅ | GDPR data export (JSON) |
| GET | `/cities` | — | `[{ city, country, slug, venueCount }]`, published venues only |
| GET | `/venues` | — | List + filter (`lat`, `lng`, `radiusMeters`, `age`, `ageFrom`, `ageTo`, `sort`, `venueType`, `openNow`, `priceRange`, `q`, `city`=slug, `page`, `limit`) — see below |
| GET | `/venues/:idOrSlug` | — | Detail + hours + photos + `categoryRatings`, by UUID or slug (e.g. `pati-park-kafe-istanbul`) |
| POST | `/venues` | ✅ | Submit a venue (lands as `pending`) |
| PATCH | `/venues/:id` | ✅ | Owner/admin edits (location changes blocked); body must carry the `version` from `GET /venues/:id`, a stale one → `409 version_conflict` |
| GET | `/venues/:id/reviews` | — | Paginated published reviews |
| POST | `/venues/:id/reviews` | ✅ | Onboarded users only; one per venue (409 `review_exists`); `status` = `published` or `pending` (auto-moderation); ≤ 4 photos from `/uploads/review-photo`; 10/min per IP |
| PATCH | `/reviews/:id` | ✅ | Author edits; status re-moderated; 10/min per IP |
| DELETE | `/reviews/:id` | ✅ | Author or admin |
| POST | `/uploads/review-photo` | ✅ | `{ venueId, contentType }` → signed upload URL + `publicUrl` (JPEG/PNG/WebP, 5 MB); 10/min per IP |
| POST | `/reviews/:id/helpful` | ✅ | Idempotent helpful vote; 404 for unknown **or unpublished** reviews |
| POST | `/reviews/:id/report` | ✅ | Moderation queue; 10/min per IP |
| POST | `/review-photos/:id/report` | ✅ | Report an approved review photo; 10/min per IP |
| GET/POST | `/admin/*` | ✅ admin | Moderation (reviews, photos, venues, reports) and role assignment — see [Moderasyon](#moderasyon) |
| GET | `/search?q=` | — | Ranked full-text search |
| POST | `/waitlist` | — | `{ email, city?, locale?, consent: true }` → 201; duplicate email → 409; 5/min per IP |

### Venue list & detail details

- **Age:** `age` (single age, 0–18) matches `ageMin <= age <= ageMax`.
  `ageFrom` / `ageTo` (0–18, either may be omitted) match venues whose range
  overlaps: `age_min <= ageTo AND age_max >= ageFrom`. `ageFrom > ageTo` → 400.
- **Nearby:** `lat` + `lng` (+ `radiusMeters`, default 25 km) filters by
  distance and fills `distanceMeters` (otherwise `null`).
  `sort=distance` (nearest first; 400 without `lat`/`lng`) or `sort=rating`
  (best rated first, distance as tie-break). Default: nearest first when
  `lat`/`lng` are given, then rating.
- **City names** are stored in the local spelling (`İstanbul`, `İzmir`,
  `London`, `Berlin`); `?city=` and `GET /cities` use slugs (`istanbul`, `izmir`).
- **`district`** (neighbourhood, e.g. `Kadıköy`, `Camden`, `Kreuzberg`) is on
  list items and detail; `null` when unknown (venues submitted via the API).
- **`categoryRatings`** on detail: `{ cleanliness, fun, safety }`, each the
  1-decimal average of published reviews that rated that category (`null` if
  none did); the whole object is `null` when the venue has no published reviews.

### Rate limiting

`@nestjs/throttler` runs as a global guard. Counters are **per client IP and
per route**, in memory (fine for one instance; use a Redis store before
scaling out). Over the limit the API returns `429` with the usual `ApiError`
body and a `Retry-After` header.

| Scope | Limit |
|---|---|
| Every route (default) | `RATE_LIMIT_MAX_REQUESTS` per `RATE_LIMIT_WINDOW_SECONDS` (default 120 / 60 s) |
| `POST /waitlist` | 5 / min |
| `POST /venues/:id/reviews`, `POST /reviews/:id/report` | 10 / min |

`RATE_LIMIT_SKIP_IPS` (comma-separated) exempts trusted callers such as the
web server, which renders/statically builds pages from a single IP
(`127.0.0.1,::1` for local web builds).

**`TRUST_PROXY`** (default off) sets Express `trust proxy`: `1` (one proxy hop),
`loopback`, a subnet list, `true` or `false`. Behind a reverse proxy set it to
the number of hops, otherwise every client shares the proxy's IP and the rate
limit breaks. Leave it off when the API is exposed directly: with it on, a
client could spoof `X-Forwarded-For`.

### Auth (local Supabase)

Real sign-in uses a local Supabase stack (Docker) next to the PostGIS compose
stack; they do not share ports. Config lives in `supabase/config.toml`
(realtime, edge runtime, analytics and vector are off; Studio is on).

```bash
npx supabase start          # repo root; first run pulls the images
npx supabase status -o env  # URLs and keys of the running stack
npx supabase stop           # keeps data; `stop --no-backup` wipes it
```

| Service | URL |
|---|---|
| API gateway (auth, storage) | `http://127.0.0.1:54321` |
| Postgres (Supabase's own, not the app DB) | `postgresql://postgres:postgres@127.0.0.1:54322/postgres` |
| Studio | `http://127.0.0.1:54323` |
| Mailpit (every auth mail, e.g. sign-up confirmation) | `http://127.0.0.1:54324` |

- **Auth settings:** `site_url = http://localhost:3001`, redirects allowed to
  `http://localhost:3001/**`, email confirmation **on** (open the link from
  Mailpit). Google/Apple are prepared but disabled: set
  `SUPABASE_AUTH_EXTERNAL_{GOOGLE,APPLE}_CLIENT_ID` / `..._SECRET` (e.g. in
  `supabase/.env`, gitignored) and flip `enabled = true`.
- **Storage:** bucket `review-photos` (public read, 5 MB,
  `image/jpeg|png|webp`) comes from
  `supabase/migrations/20261112000000_review_photos_bucket.sql`; the
  rollback is in `supabase/rollbacks/` (empty the bucket first).
- **Keys** (`npx supabase status -o env`): copy `API_URL` →
  `SUPABASE_URL`, `SERVICE_ROLE_KEY` → `SUPABASE_SERVICE_ROLE_KEY` and,
  optionally, `JWT_SECRET` → `SUPABASE_JWT_SECRET` into `services/api/.env`.
  The web app needs `API_URL` as `NEXT_PUBLIC_SUPABASE_URL` and `ANON_KEY`
  (or `PUBLISHABLE_KEY`) as the anon key. The service role key is server-only.
- **Token verification** follows the token's `alg`: asymmetric tokens
  (ES256/RS256/EdDSA, what CLI 3.x issues locally) are checked against
  `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`; HS256 only against
  `SUPABASE_JWT_SECRET` (rejected when unset).
- **Flow:** sign up → confirm mail → sign in → `POST /auth/sync`
  `{ birthYear, acceptTerms: true, acceptPrivacy: true, policyVersion, displayName?, locale?, marketingOptIn? }`.
  18+ only. Only the birth year is known, so the gate uses the worst case
  (birthday not yet reached this UTC year): `currentYear - birthYear - 1 >= 18`.
  In 2026, 2007 and earlier pass and 2008 is rejected until 1 Jan 2027.
  Otherwise → 403 `age_restricted` (the message invites the user to sign up
  again later); the profile row (if any) and the Supabase auth user are
  deleted. Until sync, `GET /users/me` → 404 `profile_incomplete` and write
  endpoints → 403 `profile_incomplete`. Only the birth year is stored.
- **End-to-end check** (API running, stack up, seeded DB):
  `node services/api/scripts/e2e-auth-review.mjs` signs up two users through
  Mailpit, exercises sync/reviews/upload/deletion and removes everything it created.

**Moving to Supabase Cloud** — change these env values (no code changes):

| Where | Variable | Cloud value |
|---|---|---|
| API | `SUPABASE_URL` | `https://<ref>.supabase.co` |
| API | `SUPABASE_SERVICE_ROLE_KEY` | Settings → API → `service_role` (secret) |
| API | `SUPABASE_JWT_SECRET` | empty with JWT signing keys; legacy HS256 secret otherwise |
| API | `DEV_AUTH_BYPASS` | `false` (ignored anyway when `NODE_ENV=production`) |
| Web | `NEXT_PUBLIC_SUPABASE_URL` / anon key | project URL / `anon` (or publishable) key |
| Supabase | Auth URL config | production `site_url` + redirect URLs (dashboard or `supabase config push`) |
| Supabase | SMTP | a real provider instead of Mailpit (`[auth.email.smtp]`) |

Apply the bucket migration with `npx supabase link --project-ref <ref>` +
`npx supabase db push`.

### Hardening notes

- `GET /venues/:idOrSlug` returns only `published` venues; `pending`/`draft` are
  visible to the owner and admins when a valid bearer token is sent (bad token → 401).
- Env is validated at startup (`DATABASE_URL`; in production also `SUPABASE_URL` and
  `SUPABASE_SERVICE_ROLE_KEY`).
- JWTs: with `SUPABASE_URL` set, `iss` must be `${SUPABASE_URL}/auth/v1` (HS256 and JWKS).
- DB TLS: `DATABASE_SSL=true` verifies certificates by default; `DATABASE_SSL_CA`
  (PEM or file path) for a private CA; `DATABASE_SSL_REJECT_UNAUTHORIZED=false` only for local/self-signed.
- Seed refuses `NODE_ENV=production` or a non-local `DATABASE_URL` host without
  `npm run seed -- --allow-remote`; demo users/reviews need `SEED_DEMO_USERS=true`
  (default on locally, off on remote; without them venues are seeded ownerless).
- Deleting a review (or removing photos via PATCH) deletes the objects from `review-photos`.
- Errors: `409 already_reported` (migration 010: one report per user per target),
  `403 own_review` when marking your own review helpful.

### Development auth

With `NODE_ENV` set to `development` or `test` **and** `DEV_AUTH_BYPASS=true` (an unset
`NODE_ENV` keeps it off; the API logs a warning at startup when it is on; startup is
refused if `NODE_ENV=production` and `DEV_AUTH_BYPASS=true`), any request carrying
`x-dev-user-id: <uuid>` (and no `Authorization: Bearer` header — a bearer
token is always verified) is authenticated as that user. This is how you exercise
protected endpoints before Supabase is wired up:

```bash
curl -H "x-dev-user-id: 00000000-0000-4000-8000-000000000001" \
     http://localhost:3000/api/v1/users/me
```

## CI

[GitHub Actions](.github/workflows/ci.yml) runs on every push to `main` and on
pull requests (older runs on the same ref are cancelled; no secrets needed):

| Job | What it runs |
|---|---|
| `api` | shared-types build, API lint (`tsc --noEmit`), jest, `nest build` |
| `api-db` | PostGIS service container: `db:migrate`, revert every migration (one `db:revert` per `.down.sql`), `db:migrate` again, `db:check-entities` (TypeORM entities must match the migrated schema, see `docs/ORM.md`), `db:seed` — catches broken down migrations and schema drift |
| `web` | ESLint + `tsc`, vitest, `next build` against an unreachable API (fallback data) and no Supabase env |
| `mobile` | `flutter pub get`, `flutter analyze`, `flutter test` — only when `apps/mobile/**` changed |
| `docker` | builds the API image (not pushed) |

Only `services/api/src/database/migrations` is exercised; `supabase/migrations`
is not applied in CI.

## Deploy

Adım adım yayına alma rehberi (hesaplar, env değişkenleri, DNS, ilk yayın kontrol listesi): [docs/DEPLOY.md](docs/DEPLOY.md).

The API ships as a Docker image (`services/api/Dockerfile`, build context = repo root).
It runs as the non-root `node` user, has a `HEALTHCHECK` on `/api/v1/health` and
contains the compiled API plus production dependencies only (no seed, no dev tools).

```bash
docker build -f services/api/Dockerfile -t kidspot-api .

# 1. apply migrations (idempotent; run on every release, before starting the new version)
docker run --rm --env-file services/api/.env kidspot-api node dist/database/run-migrations.js up

# 2. run the API on :3000
docker run -d --env-file services/api/.env -p 3000:3000 kidspot-api
```

- **Env:** see `services/api/.env.example`. The image sets `NODE_ENV=production`,
  where startup fails without `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
  and when `DEV_AUTH_BYPASS=true`. Set `DATABASE_URL` (plus `DATABASE_SSL*` for
  managed databases) and `CORS_ORIGINS`. Do not bake `.env` files into the image
  (`.dockerignore` excludes them); pass them at runtime.
- **Rollback:** `... node dist/database/run-migrations.js down` reverts one migration per call.
- **`TRUST_PROXY`:** behind a load balancer / reverse proxy set it to the number
  of hops (usually `1`), otherwise every client shares the proxy's IP and rate
  limiting breaks. Leave it unset when the container is exposed directly.
- **Local try-out:** `docker compose -f infrastructure/docker-compose.yml --profile api up -d --build api`
  starts the image next to the dev PostGIS in development mode (dev auth bypass).
- **Seed:** `npm run db:seed` is not part of the image; it refuses non-local databases anyway.

## Gözlemlenebilirlik

**Log.** API, `nestjs-pino` ile stdout'a tek satır JSON yazar (production imajı dahil; Nest `Logger`
çağrıları da aynı akışa gider). `NODE_ENV=development` iken `pino-pretty` ile okunabilir çıktı verilir;
`pino-pretty` yalnızca devDependency'dir, production imajında yoktur. Seviye `LOG_LEVEL` ile ayarlanır
(`fatal|error|warn|info|debug|trace|silent`, vars. `info`).

Her istek tek satır log üretir: `requestId`, `req.method`, `req.path` (query yok), `res.statusCode`,
`responseTime` (ms), `userId` (yalnızca UUID; kimliksiz istekte yok). 5xx `error`, 4xx `warn`, gerisi
`info` seviyesindedir. `/api/v1/health*` istekleri loglanmaz.

```json
{"level":30,"time":1763500000000,"requestId":"3f0c…","userId":"0000…0001","req":{"method":"GET","path":"/api/v1/users/me"},"res":{"statusCode":200},"responseTime":4,"msg":"request completed"}
```

`requestId`: gelen `x-request-id` yalnızca `[A-Za-z0-9-_]`, en çok 64 karakterse kabul edilir; yoksa/bozuksa
yeni UUID üretilir. Aynı değer `x-request-id` yanıt header'ında, hata gövdesindeki `requestId` alanında,
loglarda ve Sentry `requestId` tag'inde bulunur; bir kullanıcı raporunu loga bağlamak için bunu kullanın.

Gizlilik: header'lar ve gövdeler hiç loglanmaz; ek olarak `authorization`, `cookie`, `x-dev-user-id`
header'ları ile `email`, `password`, `token`, `lat`, `lng` alanları pino `redact` ile `[REDACTED]` yapılır.
Query string loglanmaz (lat/lng/email orada olur).

**Sentry.** `SENTRY_DSN` boşsa Sentry hiç başlatılmaz ve ağ isteği yapılmaz. DSN verilirse yalnızca 5xx ve
yakalanmamış hatalar (ve purge cron hataları, `job=purge` tag'i) gönderilir; 4xx gönderilmez.
`SENTRY_ENVIRONMENT` (vars. `NODE_ENV`) ve `SENTRY_TRACES_SAMPLE_RATE` (0..1, vars. `0`) ayarlanabilir.
Olaylardan header/cookie/gövde/query ve breadcrumb'lar temizlenir, metindeki e-postalar maskelenir;
kullanıcı olarak yalnızca UUID `id` eklenir. (`@sentry/node` v11'de `sendDefaultPii` yerine
`dataCollection` vardır; hepsi kapalıya ayarlıdır.)

**Nerede görülür.** Lokal: `npm run api:dev` terminali. Container: `docker logs <container>` (JSON; Loki /
CloudWatch / Datadog gibi bir toplayıcıya `requestId` ve `userId` alanlarıyla indekslenebilir). Hatalar:
Sentry projesi, `requestId` tag'iyle aranır. Metrik (Prometheus/OTel) henüz yok.

Hazır olma: `GET /api/v1/health/ready` DB ve (yapılandırılmışsa) Supabase auth'a bakar, biri bozuksa `503`
ve `{"status":"unavailable","checks":{"database":"ok|fail","supabaseAuth":"ok|fail|skipped"}}` döner.
Docker `HEALTHCHECK` liveness (`/health`) olarak kalır; orkestratör readiness probe'unu `/health/ready`'e
yöneltebilir.

## Moderasyon

Admin uçları `/api/v1/admin/*` altındadır. Hepsi Bearer ister; çağıran **onboarded** olmalı ve
`users.role = 'admin'` olmalı (rol her istekte veritabanından okunur, token'dan değil), aksi halde
`403 { code: 'admin_required' }`. Liste uçları `{ items, page, limit, total, hasMore }` döner (`?page&limit`).
Her karar `moderation_actions` tablosuna (admin, hedef, aksiyon, not, zaman) yazılır.

| Method | Path | Notlar |
|---|---|---|
| GET | `/admin/moderation/summary` | `{ pendingReviews, pendingPhotos, pendingVenues, openReports }` |
| GET | `/admin/reviews?status=pending\|published\|rejected` | Varsayılan `pending`; `moderationReason` = `link`/`contact`/`profanity`/`null`, `reportCount`, fotoğraflar |
| POST | `/admin/reviews/:id/decision` | `{ decision: 'approve'\|'reject', note? }` → `published`/`rejected`; puan aggregate'leri trigger ile güncellenir |
| GET | `/admin/photos?status=pending\|approved\|rejected` | Varsayılan `pending` |
| POST | `/admin/photos/:id/decision` | `{ decision: 'approve'\|'reject' }`; `reject` → storage objesi silinir (silinmiş foto tekrar onaylanamaz: 409 `photo_rejected`) |
| GET | `/admin/venues?status=pending\|published\|suspended\|draft` | Varsayılan `pending` |
| POST | `/admin/venues/:id/decision` | `{ decision: 'publish'\|'reject'\|'suspend', note? }`; `reject` → `draft` (şemada `rejected` yok; mekan sahibine döner, public'te 404) |
| GET | `/admin/reports?status=open\|resolved\|dismissed` | Varsayılan `open`; `target: { title, url, status } \| null` (mekan/yorum için web yolu `/mekan/<slug>`, foto için foto URL'si) |
| POST | `/admin/reports/:id/resolve` | `{ action: 'dismiss'\|'remove_content', note? }`; `remove_content` yorumu `rejected`, fotoyu `rejected`+siler, mekanı `suspended` yapar ve aynı hedefin diğer açık raporlarını `resolved` yapar; kapalı rapor → 409 `report_closed` |
| POST | `/admin/users/:id/role` | `{ role: 'parent'\|'venue_owner'\|'admin' }`; admin kendi rolünü değiştiremez (403 `cannot_change_own_role`) |
| POST | `/review-photos/:id/report` | Kullanıcı: yayındaki (approved) fotoğrafı bildir; 409 `already_reported`; 10/min per IP |

**İlk admin:** hesap kaydolup onboarding'i tamamladıktan sonra
`npm run admin:grant --workspace @kidspot/api -- <email>`. Seed gibi uzak veritabanına karşı korumalıdır
(`NODE_ENV=production` veya yerel olmayan `DATABASE_URL` → `--allow-remote` gerekir). Sonraki adminler
`POST /admin/users/:id/role` ile atanır.

**Yorum fotoğrafları:** her fotoğrafın durumu vardır (`review_photos.status`: `pending` → `approved`/`rejected`).
Yeni yüklenen fotoğraflar `pending` başlar; **public uçlar (`GET /venues/:id/reviews`) yalnızca `approved`
fotoğrafları** döner. Yazar kendi `/users/me/reviews` ve yorum oluşturma/güncelleme yanıtlarında kendi
fotoğraflarını durumlarıyla görür. Yorum yanıtlarına eklenen `photoItems: [{ id, url, status }]`
fotoğraf şikâyeti için `id` sağlar; `photos: string[]` aynen durur. `POST /venues/:id/reviews` ve
`PATCH /reviews/:id` sözleşmesi (`photos`: `publicUrl` listesi) değişmedi. Mevcut `reviews.photos[]`
verisi migration 011 ile `approved` olarak taşındı; sütun artık okunmuyor/yazılmıyor (ileride düşürülecek).

> **Risk — public bucket:** `review-photos` bucket'ı public kalır; onay beklerken bile objenin
> URL'si bilinirse açılabilir. URL'ler tahmin edilemez (`<userId>/<venueId>/<uuid>.<ext>`) ve public
> API'ler onaylanmamış URL'yi vermez, ama bu bir erişim kontrolü değil, belirsizlik yoluyla güvenliktir
> (security by obscurity). Sertleştirmek için bucket'ı private yapıp admin ve yayındaki fotoğraflar için
> imzalı URL üretmek gerekir. Çocuk yüzü otomatik tespiti/bulanıklaştırma yoktur; yalnızca manuel kuyruk vardır.

## Purge (kalıcı silme)

`DELETE /users/me` hesabı hemen soft-delete eder ve `deletion_requests` kaydı açar (30 gün sonra vadesi
gelir). Purge işi vadesi gelen (`scheduled_for <= now()`, `processed_at IS NULL`) kayıtlar için sırayla:
kullanıcının `review-photos/<userId>/` klasörünü siler → Supabase auth kullanıcısını siler (yoksa
başarılı sayılır) → `users` satırını hard delete eder (yorumlar, oylar, rızalar, foto satırları cascade;
`reports`/`venues`/`moderation_actions` referansları `NULL` olur) → isteği `processed_at` ile işaretler.
Storage veya auth silme başarısız olursa `users` satırına dokunulmaz, istek açık kalır (`attempts`,
`last_error`) ve sonraki çalışmada tekrar denenir; her adım idempotenttir.

`deletion_requests.user_id` artık FK değildir (migration 013): kullanıcı silinince istek satırı da
gitmesin, "silme yapıldı" kaydı (yalnızca opak UUID + tarihler) denetim izi olarak kalsın.

Çalıştırma:

- **CLI:** `npm run purge:deletions --workspace @kidspot/api` (`DATABASE_URL`, `SUPABASE_URL`,
  `SUPABASE_SERVICE_ROLE_KEY` gerekir; bir istek eksik kalırsa çıkış kodu 1). Docker imajında:
  `node dist/modules/purge/purge.cli.js`.
- **Zamanlanmış iş:** API içinde her gün 03:30 (`@nestjs/schedule`). `PURGE_JOB_ENABLED=true|false`;
  verilmezse `NODE_ENV=production` iken açık, diğer ortamlarda kapalı. Birden çok instance'ta
  `pg_try_advisory_lock` ile aynı anda yalnızca biri çalışır (CLI de aynı kilidi kullanır).

## Schema decisions worth knowing

These are deliberate fixes to gaps in the roadmap document:

- **`users` table exists.** The document's review schema referenced `users(id)`
  but never defined it. `users.id` mirrors Supabase `auth.users.id`, so
  credentials stay in Supabase and the product profile lives here.
- **Normalised `venue_hours`** instead of a JSONB blob, so "open now" is a SQL
  predicate rather than application-side parsing.
- **Rating aggregates via trigger** (`average_rating`, `review_count`) — the map
  and list read one row per venue instead of joining reviews on every request.
- **Reviews are unique per user per venue** (migration `008`; before: per month).
  Authors edit with `PATCH /reviews/:id`. Prevents review bombing
  while still allowing return visits.
- **Consent + deletion tables** for COPPA/GDPR-K/KVKK auditability; account
  deletion is soft-delete + a 30-day purge row, not an immediate cascade.
  At deletion time the user's reviews become `removed` (migration `009`), so
  they leave public lists, category ratings and — through the rating
  trigger — the venue averages/counts used by `/venues` and `/search`; their
  `review-photos/<userId>/` objects are deleted too.
  The Supabase auth user is deleted right away (service role) and the
  profile's email is replaced by `<id>@deleted.invalid`, so the address can
  sign up again; if photo or auth deletion fails (`photosDeleted` /
  `authUserDeleted` = false), the purge job must retry it (both idempotent).
- **Comment length (20–4000)** enforced in both DTO and database constraint.
- **`search_vector` generated column** keeps FTS in sync without an indexer;
  swap to Meilisearch when the catalogue exceeds one market.
- **Venue slugs** are generated by a DB trigger (`kidspot_slugify(name || ' ' || city)`,
  Turkish/German characters transliterated) and are *not* regenerated on rename,
  so published URLs stay stable. Collisions get an 8-char id suffix.
- **City slugs are derived, not stored**: `kidspot_slugify(city)` backs both
  `GET /cities` and the `?city=` filter (expression index). It transliterates
  `İ`/`ı` to `i`, so `İstanbul` and `Istanbul` share the slug `istanbul`.
- **Re-seeding an existing database** only fills a missing `district` and
  corrects a city's spelling when the slug is unchanged (`Istanbul` → `İstanbul`);
  everything else is still `ON CONFLICT DO NOTHING`. Venue slugs never change.
- **Waitlist consent** is enforced twice: the DTO accepts only the JSON
  boolean `true`, and the table has `CHECK (consent = TRUE)`.

## Verification

From the repo root:

```bash
npm run build --workspace @kidspot/shared-types   # tsc
npm run lint  --workspace @kidspot/api            # tsc --noEmit
npm run build --workspace @kidspot/api            # nest build
npm run test  --workspace @kidspot/api            # jest
```

With the API, local Supabase (`npx supabase start`) and PostGIS running, two scripts exercise the
real stack end to end (they clean up after themselves):

```bash
node services/api/scripts/e2e-auth-review.mjs   # sign-up, onboarding, reviews, photos, account deletion
node services/api/scripts/e2e-moderation.mjs    # admin guard, moderation queues, photo/venue/report decisions, roles, purge CLI
```

From `apps/mobile`:

```bash
flutter analyze
flutter test
```

Status on this machine (2026-11-12): the four npm commands above pass
(at that time `jest`: 12 suites, 136 tests; on 2026-12-14: 40 suites, 435 tests — run
`npm test --workspace @kidspot/api` for the current count). The Flutter
platform folders (`android/`, `ios/`) were generated with `flutter create` and
are committed as scaffolding.

Against PostGIS in docker compose: every migration was applied, reverted
(`db:revert` ×6 on 2026-11-11, 007 on 2026-11-12) and re-applied; the seed was run twice without duplicates;
every endpoint in the table above was called with `curl`, including the
validation and error paths (400/401/403/404/409).

## Roadmap alignment

This skeleton covers MVP items 1–6 from `web.md` §5 except the map UI:
map view, filters, venue detail, reviews, auth hooks, search. It also lands the
legal plumbing (§14) that the document calls mandatory: age gate fields,
consent audit trail, export and deletion endpoints.
