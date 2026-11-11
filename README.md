# KidSpot — MVP skeleton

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

| Area | Status |
|---|---|
| Database schema + migrations 001–006, each reverted and re-applied | ✅ |
| Demo seed: 43 venues in Istanbul, Ankara, Izmir, London, Berlin + 25 reviews | ✅ |
| Venue list: geo radius, age, type, price, city, open-now (per-venue timezone) filters | ✅ |
| Venue detail by UUID **or slug**, with hours + photos | ✅ |
| Cities list with venue counts (for the website) | ✅ |
| Website waitlist with mandatory KVKK/GDPR consent | ✅ |
| Full-text search (Postgres FTS, Meilisearch-compatible contract) | ✅ |
| Reviews: create / list / delete / helpful / report, rating aggregates via trigger | ✅ |
| Auth guard: dev bypass (`x-dev-user-id`) | ✅ |
| Auth guard: Supabase JWT verification | ⚠️ code only — no Supabase project configured |
| Profile, `/auth/sync`, GDPR export, soft-delete request | ✅ |
| Flutter: theme, API client, venue list + search | ✅ |
| Flutter: map view, Supabase login, onboarding, push | ⬜ next |
| Redis rate limiting, Meilisearch indexer, S3/R2 uploads | ⬜ next (containers start, the API does not use them yet) |
| Venue photos in the seed | ⬜ none — `photoUrl` is `null` for every seeded venue |
| API unit tests | ⬜ jest + ts-jest configured, no suites yet |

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
Reverting `006_waitlist` drops every collected waitlist signup.

CORS allows the origins in `CORS_ORIGINS`; the example file includes
`http://localhost:3001` (the web dev server).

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
| POST | `/auth/sync` | ✅ | Create/refresh profile after Supabase sign-in (age gate) |
| GET | `/users/me` | ✅ | Current profile |
| PATCH | `/users/me` | ✅ | Display name / locale |
| DELETE | `/users/me` | ✅ | GDPR erasure request (30-day purge) |
| GET | `/users/me/export` | ✅ | GDPR data export (JSON) |
| GET | `/cities` | — | `[{ city, country, slug, venueCount }]`, published venues only |
| GET | `/venues` | — | List + filter (`lat`, `lng`, `radiusMeters`, `age`, `venueType`, `openNow`, `priceRange`, `q`, `city`=slug, `page`, `limit`) |
| GET | `/venues/:idOrSlug` | — | Detail + hours + photos, by UUID or slug (e.g. `pati-park-kafe-istanbul`) |
| POST | `/venues` | ✅ | Submit a venue (lands as `pending`) |
| PATCH | `/venues/:id` | ✅ | Owner/admin edits (location changes blocked) |
| GET | `/venues/:id/reviews` | — | Paginated published reviews |
| POST | `/venues/:id/reviews` | ✅ | Create review (comment ≥ 20 chars) |
| DELETE | `/reviews/:id` | ✅ | Author or admin |
| POST | `/reviews/:id/helpful` | ✅ | Idempotent helpful vote |
| POST | `/reviews/:id/report` | ✅ | Moderation queue |
| GET | `/search?q=` | — | Ranked full-text search |
| POST | `/waitlist` | — | `{ email, city?, locale?, consent: true }` → 201; duplicate email → 409 |

### Development auth

With `NODE_ENV != production` and `DEV_AUTH_BYPASS=true`, any request carrying
`x-dev-user-id: <uuid>` is authenticated as that user. This is how you exercise
protected endpoints before Supabase is wired up:

```bash
curl -H "x-dev-user-id: 00000000-0000-4000-8000-000000000001" \
     http://localhost:3000/api/v1/users/me
```

## Schema decisions worth knowing

These are deliberate fixes to gaps in the roadmap document:

- **`users` table exists.** The document's review schema referenced `users(id)`
  but never defined it. `users.id` mirrors Supabase `auth.users.id`, so
  credentials stay in Supabase and the product profile lives here.
- **Normalised `venue_hours`** instead of a JSONB blob, so "open now" is a SQL
  predicate rather than application-side parsing.
- **Rating aggregates via trigger** (`average_rating`, `review_count`) — the map
  and list read one row per venue instead of joining reviews on every request.
- **Reviews are unique per user per venue per month.** Prevents review bombing
  while still allowing return visits.
- **Consent + deletion tables** for COPPA/GDPR-K/KVKK auditability; account
  deletion is soft-delete + a 30-day purge row, not an immediate cascade.
- **Comment length (20–4000)** enforced in both DTO and database constraint.
- **`search_vector` generated column** keeps FTS in sync without an indexer;
  swap to Meilisearch when the catalogue exceeds one market.
- **Venue slugs** are generated by a DB trigger (`kidspot_slugify(name || ' ' || city)`,
  Turkish/German characters transliterated) and are *not* regenerated on rename,
  so published URLs stay stable. Collisions get an 8-char id suffix.
- **City slugs are derived, not stored**: `kidspot_slugify(city)` backs both
  `GET /cities` and the `?city=` filter (expression index).
- **Waitlist consent** is enforced twice: the DTO accepts only the JSON
  boolean `true`, and the table has `CHECK (consent = TRUE)`.

## Verification

From the repo root:

```bash
npm run build --workspace @kidspot/shared-types   # tsc
npm run lint  --workspace @kidspot/api            # tsc --noEmit
npm run build --workspace @kidspot/api            # nest build
npm run test  --workspace @kidspot/api            # jest (no suites yet)
```

From `apps/mobile`:

```bash
flutter analyze
flutter test
```

Status on this machine (2026-11-11): the four npm commands above pass
(`jest` reports no suites — tests are still to be written). The Flutter
platform folders (`android/`, `ios/`) were generated with `flutter create` and
are committed as scaffolding.

Against PostGIS in docker compose: every migration was applied, reverted
(`db:revert` ×6) and re-applied; the seed was run twice without duplicates;
every endpoint in the table above was called with `curl`, including the
validation and error paths (400/401/403/404/409).

## Roadmap alignment

This skeleton covers MVP items 1–6 from `web.md` §5 except the map UI:
map view, filters, venue detail, reviews, auth hooks, search. It also lands the
legal plumbing (§14) that the document calls mandatory: age gate fields,
consent audit trail, export and deletion endpoints.
