# 05 — Olası sorular ve cevaplar (Q&A)

Her soru: **İngilizce soru**, **kısa İngilizce cevap** (sesli söyle), ardından *Türkçe derin açıklama* (senin anlaman için).
Kısaltmalar: `web/` = `apps/web/src/`, `api/` = `services/api/src/`. ⚠️ = tuzak soru.

---

## A. Mimari ve teknoloji seçimi

**1. Can you describe the architecture in one minute?**
> A Next.js web app renders pages on the server and calls a NestJS REST API. The API uses TypeORM over PostgreSQL with
> PostGIS for geographic queries. Authentication and password storage are delegated to Supabase Auth, which issues JWTs
> that the API verifies on every request. Photos go to Supabase Storage through signed upload URLs.

*Diyagram: `01-mimari.md`. İki veritabanı olduğunu unutma: uygulama DB'si (5432) ve Supabase'in auth DB'si (54322).*

**2. Why Next.js and not a plain React single-page app?**
> Venue and city pages must be indexable by search engines and fast on phones, so they are rendered on the server and
> regenerated periodically (ISR). Interactive parts like filters, map and forms are client components. One framework gives both.

*`export const revalidate = 3600` (`web/app/(tr)/mekan/[slug]/page.tsx:4`), `generateStaticParams` ile önceden üretim.*

**3. Why NestJS for the backend?**
> It gives a clear structure: modules, controllers, services, dependency injection, guards for authentication and pipes for
> validation. That maps well to the course topics, and TypeORM integrates directly.

**4. Why PostGIS? Couldn't you compute distances in JavaScript?**
> I could, but I would have to load every venue into memory first. PostGIS does the radius filter and the distance sort inside
> the database with a spatial GIST index, so only the matching page of results is returned.

*`ST_DWithin` + `ST_Distance` (`api/modules/venues/venues.service.ts:195, 211`), indeks `migrations/003_venues.sql:48`. `geography` tipinde birim metre.*

**5. What happens if the API is down?**
> The website falls back to bundled sample data and shows a "sample data" notice, so pages still render.

*`web/lib/data.ts:46-59`, `fallback-data.ts`. Örnek veri sayfaları `noindex` olur.*

---

## B. ORM ve veritabanı

**6. Why did you choose TypeORM?**
> It integrates natively with NestJS, maps classes to tables with decorators, supports transactions and pessimistic locks,
> and lets me drop a PostGIS expression into a query builder when needed. Prisma, for example, does not support the
> geography type properly.

*`docs/ORM.md:22-43`.*

**7. Where do you still use raw SQL, and why is that acceptable?**
> Only where TypeORM has no equivalent: PostGIS functions, PostgreSQL full-text search, advisory locks, a health-check ping,
> and the migration and seed scripts. Inside the API, raw SQL is only a fragment of a query builder, always with bound
> parameters. Every place is marked with a "Raw SQL (allowed)" comment.

*`grep -rn "Raw SQL (allowed)" services/api/src` hepsini listeler. Tablo: `docs/ORM.md:182-221`.*

**8. ⚠️ "You say you use an ORM, but `venues.service.ts` is full of SQL strings."**
> Those strings are expressions passed to the query builder — column references like `v.venueType = :venueType` use the
> entity's property names, and TypeORM builds the full statement, joins, pagination and parameter binding. The only
> database-specific pieces are the PostGIS and full-text functions, which no ORM abstracts. Simple reads and writes use
> repository methods like `findOneBy`, `insert`, `update`.

*Örnek: `users.service.ts:47` `findOneBy`, `reviews.service.ts:309` `manager.insert(Review, ...)`. QueryBuilder'da `v.venueType` entity özelliğidir, sütun adı `venue_type`'tır — TypeORM çevirir.*

**9. Who controls the database schema — TypeORM or you?**
> The SQL migration files are the single source of truth; `synchronize` is off, so TypeORM never alters tables. A script,
> `db:check-entities`, compares the entities with the migrated schema and CI fails if they differ.

*`api/database/data-source.ts:28`, `api/database/check-entities.ts`, `.github/workflows/ci.yml` `api-db` job'ı (migration up → hepsi down → up → kontrol → seed).*

**10. What is the N+1 problem and do you have it?**
> N+1 means one query for a list and then one extra query per row. I avoid it: the venue list gets the cover photo and the
> "open now" flag as subqueries in the same SQL statement, and review lists load all photos for the page with a single
> `IN (...)` query.

*`venues.service.ts:212-227` (alt sorgular), `reviews.service.ts:168-187` (`withPhotos`, tek sorgu). Mekan detayında fotoğraf, saatler ve kategori puanları 3 sorgu, paralel (`Promise.all`, `venues.service.ts:324`).*

**11. How are the average rating and review count kept up to date?**
> A database trigger recalculates them from the published reviews whenever a review is inserted, updated or deleted, so the
> list and map read one row per venue instead of aggregating reviews on every request.

*`migrations/004_reviews.sql:51-86`; eşzamanlılık düzeltmesi `migrations/014_venue_rating_lock.sql`. Bir de soru 18'e bak.*

---

## C. Eşzamanlılık (en önemli bölüm)

**12. Do you use transactions? Which isolation level?**
> Yes, with `dataSource.transaction(...)`: if anything throws inside, everything is rolled back. I don't change the isolation
> level, so it is PostgreSQL's default, READ COMMITTED. Where READ COMMITTED alone is not enough, I add row locks, unique
> constraints or atomic updates.

*`grep -rn "isolation" services/api/src` → sonuç yok. Örnekler: `reviews.service.ts:307`, `admin.service.ts:341`, `auth.service.ts:76`, `users.service.ts:118`, `purge.service.ts:105`.*
*READ COMMITTED: her SQL ifadesi, başladığı anda commit edilmiş veriyi görür. "Kirli okuma" (dirty read) yok, ama aynı transaction'da iki okuma arasında başkası veri değiştirebilir.*

**13. Pessimistic or optimistic locking — which do you use and why?**
> Both, each where it fits. Pessimistic locking — `SELECT ... FOR UPDATE` through TypeORM's `setLock('pessimistic_write')` —
> for moderation decisions: they take milliseconds and a conflict must never produce a wrong state, for example a deleted
> photo shown as approved, so the second admin simply waits. Optimistic locking with a version column for venue editing:
> an editor may keep a form open for minutes, so holding a database lock is impossible. The client sends back the version it
> loaded; the update only matches `WHERE id = :id AND version = :version`, and if someone saved in between, it gets 409
> `version_conflict` instead of silently overwriting the other change.

*Pesimistik: `admin.service.ts:405` (foto, `FOR UPDATE OF p` yalnızca foto satırını kilitler, join'lenen yorumu değil), `:554` (şikayet), `auth.service.ts:102` (profil); trigger içinde `migrations/014_venue_rating_lock.sql:22` (`FOR NO KEY UPDATE`, soru 18).*
*Optimistik: `migrations/015_venue_version.sql:8` (sütun), `entities/venue.entity.ts:172` (`@VersionColumn`), `dto/update-venue.dto.ts:24-31` (`version` zorunlu), compare-and-set `venues.service.ts:485-497`. Mekan detayı `version`'ı döndürür (`:290`, `:396-397`). Doğrulama: aynı `version` ile eş zamanlı iki `PATCH`, 20 turun 20'sinde bir `200` + bir `409` (`docs/ORM.md:288-301`).*
*Dürüst not: web'de mekan düzenleme ekranı yok; bu API seviyesinde (curl ile gösterilir, `04-demo-senaryosu.md` adım 8c). Bkz. soru 47.*

**14. What happens if two admins resolve the same report at the same time?**
> The first transaction locks the report row with FOR UPDATE. The second waits on the same row. When the first commits,
> the second sees the report is already closed and returns 409 `report_closed`. The content is removed once and the audit
> log has one entry. A script fires both requests in parallel and checks exactly this.

*`admin.service.ts:546-563`; anlatım `docs/ORM.md:303-309`. Otomatik kanıt: `services/api/scripts/e2e-concurrency.mjs` senaryo a (5/5 tur PASS).*

**15. What if the same user submits two reviews for the same venue at the same time, from two tabs?**
> Both requests can pass the application checks, but the unique constraint on (venue_id, user_id) lets only one INSERT
> succeed. The other gets PostgreSQL error 23505, which the API maps to 409 `review_exists`. The rule is enforced by the
> database, so the race cannot be won.

*`migrations/008_review_one_per_user.sql:9`, `reviews.service.ts:326-333`. Otomatik kanıt: `e2e-concurrency.mjs` senaryo d; demo `04-demo-senaryosu.md` adım 8.*

**16. A hundred users click "helpful" on the same review at the same moment. Is the counter correct?**
> Yes. Each vote is inserted into `review_helpful`, whose primary key is (review_id, user_id), with ON CONFLICT DO NOTHING.
> The counter is incremented in the database with `helpful_count = helpful_count + 1`, not read in the application and written
> back, so no increment is lost. A double click by the same user inserts nothing the second time and does not increment.

*`reviews.service.ts:458-482`; `e2e-concurrency.mjs` senaryo c (aynı kullanıcı 5× paralel → +1). "Lost update" = iki istek 5 okur, ikisi de 6 yazar → bir artış kaybolur. Atomik ifade bunu engeller çünkü PostgreSQL UPDATE satırı kilitler ve ikinci UPDATE güncel değer üzerinden hesaplar.*

**17. What if a user signs in for the first time in two tabs simultaneously?**
> Both requests try `INSERT ... ON CONFLICT DO NOTHING`. PostgreSQL makes the second insert wait for the first to commit,
> then it inserts nothing. The second request notices that and locks and updates the existing row. Result: one profile, both
> requests succeed.

*`auth.service.ts:79-118`; `e2e-concurrency.mjs` senaryo e (iki paralel `/auth/sync` → ikisi `200`, tek `users` satırı).*

**18. ⚠️ Two different users review the same venue at exactly the same moment. Is the average rating still correct?**
> Yes — and this was a real bug I found and fixed with migration 014. The rating trigger recalculated the count and average
> from the transaction's snapshot. Under READ COMMITTED two simultaneous inserts each computed the aggregate without the
> other's uncommitted review, and the second write overwrote the first: a lost update. A test script with 20 parallel
> reviews showed 0 of 20 rounds correct. Now the trigger first locks the venue row with `FOR NO KEY UPDATE`; the second
> writer waits, and its next statement takes a fresh snapshot that includes the first review. The same script now shows
> 20 of 20 rounds correct.

*Kod: `migrations/014_venue_rating_lock.sql:19-36` (kilit `:22`, açıklama `:1-18`). Ölçüm: `node services/api/scripts/race-rating.mjs` (yalnızca yerel DB'ye bağlanır; `docs/ORM.md:267-286`). Önce 0/20, sonra 20/20 — koordinatörün ölçümü.*
*Takip sorusu "Why `FOR NO KEY UPDATE` and not `FOR UPDATE`?" → "Inserting a review already holds `FOR KEY SHARE` on the venue row because of the foreign key check. `FOR UPDATE` conflicts with `KEY SHARE`, so two concurrent inserters would deadlock. `FOR NO KEY UPDATE` doesn't conflict with `KEY SHARE`, only with itself, so it serialises the writers without deadlocks — and it's the same lock the UPDATE takes anyway." (`014_venue_rating_lock.sql:14-18`)*
*Neden yeni snapshot? READ COMMITTED'da fonksiyon içindeki her yeni SQL ifadesi yeni bir snapshot alır; kilit alındıktan sonra çalışan UPDATE, ilk transaction'ın commit ettiği yorumu görür (`:10-12`).*

**19. What happens if a user deletes their account twice at the same time?**
> The first `UPDATE users ... WHERE deleted_at IS NULL` locks the row until commit. The second waits, then matches no row
> because `deleted_at` is set, and does not create a second deletion request.

*`users.service.ts:118-140`.*

**20. How do you make sure the nightly purge job runs only once if there are several API instances?**
> With a PostgreSQL advisory lock: `pg_try_advisory_lock` with a fixed key. Only one session gets it; the others skip the run
> immediately. The lock is taken and released on the same dedicated connection, because it is session-level.

*`database.service.ts:34-51`, `purge.service.ts:56-63`, anahtar `726_001_001` (`purge.service.ts:10`). Neden aynı bağlantı: havuzdan rastgele bir bağlantıyla `unlock` denersen, kilidi o bağlantı tutmadığı için bırakılmaz.*

---

## D. Güvenlik

**21. How do you prevent SQL injection?**
> User input is never concatenated into SQL. The query builder uses named parameters, which the driver sends separately from
> the SQL text, and DTO validation rejects malformed input before it reaches the service.

*`venues.service.ts:183` (`:venueType`). Ham `pg` scriptleri `$1` kullanır (`grant-admin.ts:30-33`). Tam metin aramada kullanıcı girdisi önce `toPrefixTsquery` ile yalnızca harf/rakama indirgenir (`api/modules/search/prefix-tsquery.ts:18-25`) ve yine parametre olarak bağlanır.*

**22. ⚠️ "But here you use a template string: `` `ST_DWithin(v.location, ${SEARCH_POINT}, :radius)` ``. Isn't that injection?"**
> No — `SEARCH_POINT` is a constant defined in the code, not user input. The user's values are `:lng`, `:lat` and `:radius`,
> which are bound parameters.

*`venues.service.ts:25` (sabit), `:195-199` (parametreler). Aynı şey `isOpenNow` alt sorgusu için geçerli: `getQuery()` sabit SQL üretir.*

**23. How do you protect against XSS?**
> React escapes everything it renders. The only raw HTML is the JSON-LD script tag for SEO, and its content is escaped. On
> top of that there is a Content-Security-Policy that limits scripts, images and connections to known origins, plus
> X-Frame-Options DENY and nosniff. Honest limitation: script-src still allows 'unsafe-inline' because the pages are
> statically generated and Next.js cannot add a per-request nonce to static pages.

*`web/components/json-ld.tsx:4`, kaçış `web/lib/seo.ts:101-103` (`<`, `>`, `&` karakterleri JSON içinde `\u003c`, `\u003e`, `\u0026` olarak yazılır; böylece veri içindeki `</script>` etiketi kapatamaz). CSP `apps/web/next.config.ts:32-69`, başlıklar `:71-80`. API'de `helmet()` (`api/main.ts:36`).*

**24. What about CSRF?**
> CSRF works when the browser automatically attaches credentials, typically cookies. My API does not read cookies at all — it
> only accepts a JWT in the Authorization header, which the browser never adds on its own to a cross-site request. So a
> malicious site cannot make an authenticated call. CORS also restricts which origins may call the API.

*`api/modules/auth/jwt-auth.guard.ts:42-48` (yalnızca `Authorization: Bearer`), web `web/lib/account-api.ts:68`. CORS `api/main.ts:51-58`. Not: Supabase oturumu tarayıcıda çerezde tutulur (`web/lib/supabase/client.ts:10`) ama bu çerezi yalnızca Next.js proxy'si "giriş yapmış mı" yönlendirmesi için okur (`web/proxy.ts`); API çereze bakmaz. Next.js server action yok, bu yüzden çerezle çalışan bir POST ucu da yok.*

**25. ⚠️ "Show me where the password is hashed."**
> It is not in my code, on purpose. Passwords go from the browser directly to Supabase Auth (GoTrue), which hashes them with
> bcrypt and stores them in its own `auth.users` table. My API never receives a password. Writing password storage yourself is
> one of the easiest ways to introduce a vulnerability, so I use a well-tested auth server. I can show the bcrypt hash in
> Supabase Studio and the password policy in `supabase/config.toml`.

*Kanıt: `web/components/auth/sign-up-form.tsx:99` (`supabase.auth.signUp`), Studio → `auth.users.encrypted_password` (`$2a$...`; yerel stack'te doğrulandı). Politika `supabase/config.toml:186-190`. Ayrıntı `03-kriterler.md` §6.*

**26. Why bcrypt and not SHA-256 or MD5?**
> MD5 and SHA are designed to be fast, so an attacker with a stolen database can try billions of guesses per second on a GPU.
> bcrypt is deliberately slow with a tunable cost factor, and it adds a random salt per password, so identical passwords get
> different hashes and precomputed rainbow tables don't work.

*bcrypt 72 bayttan uzun şifrenin devamını yok sayar → kayıt formunda `maxLength={72}` (`sign-up-form.tsx:199`). Argon2id bugün en çok önerilen; bcrypt hâlâ kabul gören bir seçim.*

**27. Is the password policy only checked in the browser?**
> No. The rule — at least 8 characters with lower case, upper case and a digit — is configured in Supabase Auth, so the server
> rejects weak passwords with `weak_password` even if someone bypasses my form. The browser check mirrors it for instant feedback.

*Sunucu `config.toml:186, 190`; istemci `web/lib/auth/password-rules.ts:16-34`.*

**28. How does the API verify a JWT?**
> It reads the algorithm from the token header. Asymmetric tokens are verified against Supabase's public keys from the JWKS
> endpoint; HS256 only against a configured secret, so an attacker cannot switch algorithms. It checks the signature,
> expiry, audience `authenticated` and the issuer, which must be our Supabase project. The user id comes from the `sub` claim.

*`api/modules/auth/supabase-jwt.service.ts:22-26` (strateji), `:48-52` (aud, iss), `:96-99` (`jwtVerify`), `:106-115` (`sub`). Anahtarlar `createRemoteJWKSet` ile önbelleklenir (`:80-86`).*

**29. A JWT can't be revoked. What if a token is stolen, or the account is deleted?**
> Access tokens live one hour and refresh tokens are rotated, so the window is limited. When an account is deleted, the API
> deletes the Supabase auth user immediately, so the refresh fails; and write endpoints also check that the profile exists and
> is not soft-deleted, so a still-valid token of a deleted account cannot write.

*`config.toml:168, 174`; `users.service.ts:142-143` (auth kullanıcısı silinir); `requireOnboarded` → `findProfile` `deletedAt IS NULL` (`users.service.ts:46-61`).*

**30. How is authorization done for admins?**
> A second guard, `AdminGuard`, loads the user's profile from the database on every request and requires role `admin`.
> The role is never taken from the token, so a role change takes effect immediately and a forged claim is useless.

*`api/modules/admin/admin.guard.ts:20-32`, `admin.controller.ts:31`. Admin kendi rolünü değiştiremez (`admin.service.ts:612-619`).*

**31. Do you have rate limiting?**
> Yes, a global guard limits each IP to 120 requests per minute per route by default; writing reviews, reports and photo
> uploads are limited to 10 per minute, the waitlist to 5. Over the limit the API returns 429 with Retry-After. Supabase Auth
> has its own limits for sign-in and sign-up. The counters are in memory, which is fine for one instance; for several instances
> I would move them to Redis.

*`api/common/rate-limits.ts:8-13, 32-52`; `config.toml:202-212`.*

**32. How do you validate input?**
> Every body and query string is a DTO class with class-validator decorators. The global ValidationPipe uses `whitelist` and
> `forbidNonWhitelisted`, so unknown fields cause a 400 instead of being silently passed to the database — that prevents
> mass assignment, for example someone sending `"role": "admin"`. The database repeats the critical rules as CHECK constraints.

*`api/main.ts:40-47`. Örtük tip dönüşümü bilerek kapalı (`:44-46`), yoksa `"false"` string'i `true` olurdu. `NoNullBytesPipe` `\u0000` karakterini reddeder.*

**32b. ⚠️ "What if the client sends `null`, or a boolean where you expect a number?"**
> Both get a 400 now. class-validator's `@IsOptional` treats `null` like a missing field and skips all validators, so an
> explicit `null` used to reach the service and either hit a NOT NULL column — a 500 — or was misread. I added
> `IsOptionalNonNull`: a field may be omitted, but `null` is rejected. `null` stays allowed only where it really clears a
> nullable column, like a venue's phone. For numbers, `@Type(() => Number)` converted `true` to 1 and `[3]` to 3; my
> `ToNumber` converts only numeric strings, so anything else fails `@IsInt`.
>
> This also closed a real moderation bypass I found. A review with a link in it goes to `pending`. Editing it with
> `PATCH { "comment": null }` made the auto-moderation check "no text", which passes, so the review was set to `published` —
> but the update kept the stored comment because it skips null. The link went public without a moderator. Now that request
> is a 400 and the review stays pending.

*Dekoratörler `api/common/validation/body-fields.ts:14-19` (`IsOptionalNonNull`), `:29-33` (`ToNumber`). Yorum DTO'su `reviews/dto/update-review.dto.ts:17-23` (açıklama), `:54` (`comment`). Hatanın mekanizması: durum `null` yorumdan hesaplanıyordu (`reviews.service.ts:354-355`, `statusAfterEdit` `:130-137`, `review-moderation.ts:61-69` boş metinde sebep yok → `published`), ama yorum yalnızca `null` değilse yazılıyor (`reviews.service.ts:364`). Kanıt: `services/api/scripts/e2e-validation.mjs` (11 kontrol, `ALL CHECKS PASSED`: `comment: null` → 400 ve satır `pending` kalır; `marketingOptIn: null` → 400; admin `name: null` → 400), birim testleri `body-fields.spec.ts` ve DTO spec'leri (commit c840416).*

**33. How do you make file uploads safe?**
> The file never goes through my server. The API issues a signed upload URL only to onboarded users, for a published venue,
> with a server-generated path `userId/venueId/random-uuid.ext`. The bucket enforces 5 MB and JPEG/PNG/WebP. When the review
> is saved, every photo URL is checked to be inside this user's folder for this venue, so you can't attach someone else's file
> or an external link. New photos are `pending` until an admin approves them.

*`api/modules/uploads/uploads.service.ts:35-67`, `review-photo-url.ts:18-24, 52-68`, `reviews.service.ts:107-124`. Zayıf nokta (README'de yazıyor): bucket public, onay bekleyen fotoğrafın URL'sini bilen açabilir; URL tahmin edilemez ama bu "security by obscurity". İyileştirme: private bucket + imzalı okuma URL'si. MIME tipi başlıktan kontrol ediliyor, dosya içeriği (magic bytes) değil.*

---

## E. Gizlilik, ürün, web

**34. How do you handle GDPR/KVKK account deletion?**
> Deletion is immediate for what is visible: the profile is soft-deleted and its email replaced, reviews are hidden, photos and
> the Supabase auth user are deleted. A deletion request is queued, and a daily job permanently deletes the profile after 30
> days. If a step fails it is recorded and retried; every step is idempotent. Users can also export their data as JSON.

*`users.service.ts:115-145` (silme), `:148-...` (export), `api/modules/purge/purge.service.ts:86-128`, cron `purge.job.ts:21` (her gün 03:30). Onay diyaloğu `account-view.tsx:337-363`.*

**35. Why 18+ only, and how is age checked?**
> Accounts are for parents. We only ask for the birth year, so we assume the worst case — the birthday hasn't come yet this
> year. Under 18, the API deletes the profile and the auth user and returns 403. The same rule runs in the browser so nothing
> is sent for a minor.

*`api/modules/auth/age-gate.ts:10-16`, `auth.service.ts:49-60`, `web/lib/auth/signup.ts:24-26`. Yol haritası ebeveyn onaylı bir akıştan bahsediyordu; karar 18+ (`EKSIKLER.md:332`).*

**36. How does internationalisation work?**
> Turkish is the default with Turkish URLs, English lives under `/en` with English URLs. Each language has its own root layout,
> so the `lang` attribute is correct in the server HTML, and texts come from typed dictionaries. Filter URL keys are shared, so
> a link survives a language switch.

*`web/i18n/routes.ts:27-58`, `web/i18n/dictionaries/tr.ts`, `en.ts`; `web/views/root-shell.tsx:67-70`.*

**37. SSR or CSR — and why does it matter for SEO?**
> Public pages are server-rendered or statically generated with periodic regeneration, so crawlers get full HTML and there is
> structured data (JSON-LD). Filtered explore pages are marked noindex so search engines don't index endless filter combinations.
> Account and admin pages are client-side and not indexed.

*`web/views/explore-page.tsx:35` (`noindex`), `web/app/sitemap.ts`, `robots.ts`, JSON-LD `web/lib/seo.ts:107`.*

**38. Is it a real PWA? Does it work offline?**
> It is installable: it has a web app manifest per language, maskable icons and standalone display, and it is designed for
> phones. It does not work offline yet, because there is no service worker. That is on my improvement list.

*`web/lib/web-manifest.ts:16-39`. `grep -rn serviceWorker apps/web/src` boş.*

**39. ⚠️ "Where is your Post/Redirect/Get?"**
> The classic pattern doesn't apply because the browser never posts an HTML form to the server: all forms prevent the default
> submit and send JSON with fetch, so there is no POST in the browser history that a refresh could repeat. After a successful
> sign-in or sign-up the app navigates with `router.replace`, which is the client-side redirect, searches are GET forms with
> the state in the URL, buttons are disabled while submitting, and the server is idempotent — a duplicate review returns 409.

*Ayrıntı ve satırlar: `03-kriterler.md` §5. Uydurma yapma; "PRG var" deme.*

**40. Where are the confirmation dialogs for irreversible actions?**
> Deleting the account — with an extra "I understand" checkbox — deleting a review, and moderation actions that remove
> content all use one modal dialog component built on the native dialog element. Approve actions are one click because they
> are reversible.

*`web/components/confirm-dialog.tsx`, kullanım `account-view.tsx:337, 365`, `venue-reviews.tsx:307`, `admin-dialogs.tsx:42`.*

---

## F. Kalite, test, süreç

**41. How did you test it?**
> Unit tests with Jest for the API — 435 tests in 40 suites — and Vitest with Testing Library for the web — 320 tests
> in 27 files. The database layer is tested with a TypeORM mock that checks locks and atomic updates. Scripts run the real
> stack end to end: sign-up through Mailpit, onboarding, reviews with photos, moderation, account deletion — plus a
> concurrency script that fires five race scenarios in parallel, five times each, a rating-race script, and a validation
> script that sends `null` and wrong types over HTTP.

*Sayılar (koordinatörün doğruladığı, 14 Aralık 2026): API 435 jest testi / 40 suite, web 320 vitest testi / 27 dosya. Sunumdan önce `npm test --workspace @kidspot/api` ve `npm test --workspace @kidspot/web` çalıştırıp çıktıdaki gerçek sayıyı söyle. E2E: `services/api/scripts/e2e-auth-review.mjs`, `e2e-moderation.mjs`, `e2e-concurrency.mjs` (senaryolar `:7-17`), `race-rating.mjs`, `e2e-validation.mjs` (11 kontrol). ORM mock: `services/api/test/orm-mock.ts`.*

**42. Do you have CI?**
> Yes, GitHub Actions: type-check, tests and build for API and web; a job with a real PostGIS container that applies all
> migrations, reverts them, applies them again, checks entities against the schema and runs the seed; Flutter analyze; and a
> Docker build of the API.

*`.github/workflows/ci.yml`. Tetik: `main` ve `ders-projesi` dallarına push + pull request (`:3-6`). E2E/eşzamanlılık scriptleri CI'da çalışmaz (Supabase stack'i gerekir), elle çalıştırılır.*

**43. How do you see errors in production?**
> Structured JSON logs with a request id that is also returned in the error response, and optional Sentry for server errors.
> Personal data like emails, passwords and tokens is redacted from logs.

*`api/observability/logging.ts`, `request-id.ts`, `sentry.ts`; README "Gözlemlenebilirlik".*

**44. Did you use AI tools?**
> Yes, I used AI coding assistants for a large part of the implementation, and I've gone through the code so I can explain
> every part. (Hocaya önceden sor: `hoca-eposta.md`.)

*Dürüst ol. Hoca bir dosya açtığında "bu satır ne yapıyor" sorusuna cevap verebilmen, kimin yazdığından daha önemli.*

**45. What would you improve with more time?**
> Enforce the current-password check on the server with Supabase's secure password change; a private storage bucket with
> signed read URLs for photos awaiting moderation; a venue editing screen in the web app on top of the optimistic-locking
> API; Redis-backed rate limiting for several instances; a service worker for offline use; a stricter CSP without
> `unsafe-inline`; and finishing the Flutter app.

*Kaynak: bu belgedeki zayıf noktalar + `EKSIKLER.md`. Ek: e-posta servisi (Resend) yalnızca planda; Redis/Meilisearch container'ları çalışıyor ama API kullanmıyor.*

**46. ⚠️ "Your change-password form asks for the current password. Is that enforced by the server?"**
> Honestly, no — it's a client-side check. The form re-authenticates with `signInWithPassword` using my own email before
> calling `updateUser`, so a normal user must know the current password. But in my configuration Supabase's `updateUser`
> doesn't require it, so someone holding a stolen session token could call the auth API directly. Server-side enforcement
> needs Supabase's `secure_password_change` setting with the reauthentication nonce flow, which I haven't implemented.
> Password reset by email intentionally doesn't ask for the old password.

*İstemci kontrolü `web/lib/auth/password.ts:107-122` (`verifyCurrentPassword`), form `web/components/account/change-password.tsx:56-71`. Kapalı ayar `supabase/config.toml:234-238`; kodun kendi yorumu `password.ts:131-135`. Başarılı değişimde diğer oturumlar kapatılır (`password.ts:150`).*

**47. ⚠️ "Show me optimistic locking in the UI."**
> There's no venue editing screen in the web app yet — venues are submitted and moderated, editing is API-level for now.
> I can show it with two requests: both send the same version, one gets 200, the other 409 `version_conflict`.

*`PATCH /venues/:id` gövdesinde `version` zorunlu (`dto/update-venue.dto.ts:24-31`), yoksa `400`. Yalnızca sahip veya admin (`venues.service.ts:438-449`). Diğer TypeORM güncellemeleri (ör. admin onayı) de `version`'ı artırır, puan trigger'ı artırmaz (`docs/ORM.md:297-299`).*
