# KidSpot — MVP skeleton

Kid-friendly venues discovery platform. This repository is the **Phase 1 MVP
foundation** from the roadmap in `vault_obs/web.md`: working backend, database
schema and a Flutter client shell — not yet a launched product.

```
kidspot/
├── apps/mobile/              Flutter client (iOS / Android)
├── packages/shared-types/    API contract types shared across the repo
├── services/api/             NestJS REST API + PostgreSQL/PostGIS
└── infrastructure/           docker-compose: postgres, redis, meilisearch
```

## What works today

| Area | Status |
|---|---|
| Database schema + migrations (PostGIS, triggers, rating aggregates) | ✅ |
| Venue list with geo radius, age, type, price, open-now filters | ✅ |
| Venue detail with hours + photos | ✅ |
| Full-text search (Postgres FTS, Meilisearch-compatible contract) | ✅ |
| Reviews: create / list / delete / helpful / report | ✅ |
| Auth guard (Supabase JWT + dev bypass) | ✅ |
| Profile, GDPR export, soft-delete request | ✅ |
| Flutter: theme, API client, venue list + search | ✅ |
| Flutter: map view, Supabase login, onboarding, push | ⬜ next |
| Redis rate limiting, Meilisearch indexer, S3/R2 uploads | ⬜ next |

## Quick start

### 1. Infrastructure

```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

> Docker Desktop is required. It is **not** installed on the current machine,
> so the steps below are verified at the type level only (see *Verification*).

### 2. API

```bash
cp services/api/.env.example services/api/.env
npm install
npm run db:migrate
npm run db:seed
npm run api:dev
```

Health check: `GET http://localhost:3000/api/v1/health`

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
| GET | `/venues` | — | List + filter (`lat`, `lng`, `radiusMeters`, `age`, `venueType`, `openNow`, `priceRange`, `q`) |
| GET | `/venues/:id` | — | Detail + hours + photos |
| POST | `/venues` | ✅ | Submit a venue (lands as `pending`) |
| PATCH | `/venues/:id` | ✅ | Owner/admin edits (location changes blocked) |
| GET | `/venues/:id/reviews` | — | Paginated published reviews |
| POST | `/venues/:id/reviews` | ✅ | Create review (comment ≥ 20 chars) |
| DELETE | `/reviews/:id` | ✅ | Author or admin |
| POST | `/reviews/:id/helpful` | ✅ | Idempotent helpful vote |
| POST | `/reviews/:id/report` | ✅ | Moderation queue |
| GET | `/search?q=` | — | Ranked full-text search |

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

Status on this machine: all of the above pass. The Flutter platform folders
(`android/`, `ios/`) were generated with `flutter create` and are committed as
scaffolding.

Migrations can only be exercised against a running PostGIS instance
(`docker compose up`), which is not available here — the SQL in
`services/api/src/database/migrations/` has not been executed yet.

## Roadmap alignment

This skeleton covers MVP items 1–6 from `web.md` §5 except the map UI:
map view, filters, venue detail, reviews, auth hooks, search. It also lands the
legal plumbing (§14) that the document calls mandatory: age gate fields,
consent audit trail, export and deletion endpoints.
