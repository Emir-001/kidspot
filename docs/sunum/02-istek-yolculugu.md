# 02 — Bir isteğin yolculuğu (Journey of a request)

Üç akış, adım adım. Her adımda: **dosya:satır → ne oluyor → neden**.
Kısaltmalar: `web/` = `apps/web/src/`, `api/` = `services/api/src/`.

Önce API'de **her** istekte çalışan ortak boru hattı (pipeline), çünkü üç akışta da tekrar ediyor:

| Sıra | Ne | Nerede |
|---|---|---|
| 1 | `helmet()` güvenlik başlıkları | `api/main.ts:36` |
| 2 | Rate limit guard (IP + rota başına sayaç, varsayılan 120/dk) | `api/app.module.ts:27,41`, `api/common/rate-limits.ts:32-52` |
| 3 | Rotanın kendi guard'ı (`JwtAuthGuard`, `AdminGuard`) | controller'daki `@UseGuards(...)` |
| 4 | `NoNullBytesPipe`: `\u0000` içeren girdi → 400 | `api/main.ts:39`, `api/common/pipes/no-null-bytes.pipe.ts` |
| 5 | `ValidationPipe({ whitelist, forbidNonWhitelisted, transform })`: JSON/query → DTO sınıfı, kurallara uymayan → 400, DTO'da olmayan alan → 400 | `api/main.ts:40-47` |
| 6 | Controller → Service → TypeORM | modül dosyaları |
| 7 | Hata olursa `HttpExceptionFilter` tek tip JSON döner, 5xx'te detay gizlenir | `api/main.ts:49` |

---

## (a) Kayıt → doğrulama e-postası (24 saat) → giriş → `/auth/sync` (18+ yaş kapısı)

### 1. Form doldurulur (tarayıcı) — `/kayit` veya `/en/sign-up`
- Sayfa: `web/app/(tr)/kayit/page.tsx` → bileşen `web/components/auth/sign-up-form.tsx`.
- Gönder'e basınca `onSubmit` (`sign-up-form.tsx:71`):
  - `event.preventDefault()` (`:72`): tarayıcı klasik form POST'u yapmaz, her şeyi JavaScript `fetch` ile yapar.
  - `if (status.kind === 'submitting') return;` (`:73`) + buton `disabled` (`:236`): **çift gönderim engeli**.
  - `validateSignUp(values)` (`:74`, tanım `web/lib/auth/signup.ts:90-101`): e-posta formatı, şifre kuralları,
    doğum yılı seçili mi, iki zorunlu onay kutusu işaretli mi.
  - Şifre kuralı `web/lib/auth/password-rules.ts:16-34`: en az 8 karakter, küçük harf, büyük harf, rakam.
    **Neden istemcide de?** Kullanıcıya anında geri bildirim için. Asıl zorlama sunucuda (Supabase) — bkz. 03-kriterler.
  - Yaş: `isOldEnough(birthYear)` (`:81`, `signup.ts:24-26`). 18 yaş altıysa **hiçbir şey gönderilmeden** red ekranı.
- Şifre alanı `maxLength={72}` (`:199`): bcrypt yalnızca ilk 72 baytı kullandığı için.

### 2. Supabase'e kayıt (tarayıcı → Supabase Auth, bizim API'ye değil)
- `savePendingSignUp(email, body)` (`:94`, `signup.ts:151-158`): doğum yılı ve onaylar **tarayıcının localStorage'ına**
  konur. Neden? E-posta doğrulanmadan sunucuda hiçbir profil oluşmasın (veri minimizasyonu).
- `supabase.auth.signUp({ email, password, options: { emailRedirectTo } })` (`:99`).
  Şifre HTTPS ile doğrudan GoTrue'ya gider; GoTrue bcrypt ile hash'leyip `auth.users` tablosuna yazar.
- E-posta doğrulama açık olduğu için oturum dönmez → "e-postanı kontrol et" ekranı (`:124-125`).

### 3. Doğrulama e-postası
- GoTrue e-postayı gönderir; yerelde Mailpit'e düşer (`http://127.0.0.1:54324`).
- Ayarlar `supabase/config.toml`: `enable_confirmations = true` (`:233`), `otp_expiry = 86400` (`:248`) → **link 24 saat geçerli**,
  `site_url` + izinli yönlendirmeler `http://localhost:3001/**` (`:162-166`) → link başka bir siteye yönlendirilemez.

### 4. Linke tıklama → `/auth/callback`
- `web/components/auth/auth-callback.tsx:35-88`.
  - URL'deki `?code=` → `exchangeCodeForSession(code)` (`:61`) (PKCE akışı) veya `token_hash` → `verifyOtp` (`:63`).
  - Oturum oluştu → `completeAuth()` (`:79`, tanım `web/lib/auth/complete.ts:51-75`).
- `completeAuth`: localStorage'da bekleyen kayıt varsa (`complete.ts:58`) → `syncProfile` → `POST /auth/sync`.
  Yoksa (link başka cihazda açıldıysa) `GET /users/me`; `404 profile_incomplete` → onboarding formu (`:67`) aynı bilgileri tekrar sorar.
- Başarılıysa `router.replace(target)` + `router.refresh()` (`:82-83`). `replace` = geçmişe yeni kayıt eklemez (geri tuşu callback'e dönmez).

### 5. Giriş (sonraki seferler) — `/giris`
- `web/components/auth/sign-in-form.tsx:52-97`: `signInWithPassword` (`:85`) → `completeAuth()` (`:91`) → `router.replace(next)` (`:43`).
- Hesap/admin sayfaları ayrıca `web/proxy.ts:11-19` tarafından korunur: oturum yoksa giriş sayfasına **redirect**.
  Bu sadece kullanıcı deneyimi; asıl yetki kontrolü API'de.

### 6. `POST /auth/sync` — API tarafı
1. **Token web'den nasıl gelir:** `web/lib/account-api.ts:59` token'ı Supabase oturumundan alır, `:68`
   `Authorization: Bearer <token>` ekler. Gövde `buildSyncBody` (`signup.ts:123-134`).
2. **Guard:** `api/modules/auth/auth.controller.ts:9` → `JwtAuthGuard.canActivate` (`api/modules/auth/jwt-auth.guard.ts:40-69`)
   → `SupabaseJwtService.verify` (`api/modules/auth/supabase-jwt.service.ts:40-77`):
   - Token başlığındaki `alg`'a göre strateji (`:22-26`): ES256/RS256/EdDSA → Supabase'in JWKS adresindeki açık anahtarlar;
     HS256 → yalnızca `SUPABASE_JWT_SECRET`. Böylece "algoritma karıştırma" saldırısı (alg confusion) olmaz.
   - `jwtVerify(... { algorithms, audience, issuer })` (`:96-99`): imza + süre + `aud` + `iss` kontrolü.
   - `request.user = { id: sub, email }` (`:106-115`). Hata → 401.
3. **DTO doğrulama:** `api/modules/auth/dto/auth-sync.dto.ts:15-50`: `birthYear` tam sayı 1900–2100,
   `acceptTerms`/`acceptPrivacy` **tam olarak `true`** (`@Equals(true)`, `:34`, `:38`), `policyVersion` regex (`:48`).
4. **Servis:** `api/modules/auth/auth.service.ts:40-161`:
   - Gelecek yıl → 400 `invalid_birth_year` (`:41-47`).
   - **Yaş kapısı** (`:49-60`, kural `api/modules/auth/age-gate.ts:10-16`): yalnızca doğum yılı bilindiği için en kötü
     durum varsayılır: `yıl - doğumYılı - 1 >= 18`. 18 altı → profil satırı silinir, Supabase auth kullanıcısı silinir
     (service role ile, `:50-51`), **403 `age_restricted`**. Web bu kodu görünce oturumu kapatır (`complete.ts:41-46`).
   - **Transaction** (`:76-140`):
     - `INSERT ... ON CONFLICT DO NOTHING RETURNING id` (`.orIgnore()`, `:79-94`).
     - Bir şey eklenmediyse profil zaten var → `SELECT ... FOR UPDATE` (`setLock('pessimistic_write')`, `:98-103`) → güncelle (`:109-118`).
     - Satır yoksa çakışma e-postadandır → 409 `email_in_use` (`:105`, `:142-147`).
     - Rıza kayıtları (terms, privacy, opsiyonel marketing) **ekleme-yalnız (append-only)** tabloya yazılır, IP ve user-agent ile (`:121-138`).
   - **Neden transaction + kilit?** Kullanıcı iki sekmede aynı anda giriş yaparsa iki sync aynı anda gelir.
     PostgreSQL ikinci INSERT'i birincinin commit'ine kadar bekletir, sonra "çakışma, bir şey yapma" der; ikinci istek
     satırı kilitleyip günceller. Sonuç: tek profil, iki istek de 200.
5. **Yanıt:** `toPublicUser(profile)` JSON → web `router.replace(next)`.

Bu adımdan önce yazma uçlarının hepsi `requireOnboarded` çağırır (`api/modules/users/users.service.ts:55-61`):
profil yoksa veya yaş doğrulanmamışsa **403 `profile_incomplete`**. Yani yaş kapısını atlayıp yorum yazmak mümkün değil.

---

## (b) Mekan keşfi: filtreler + harita

Örnek URL: `/kesfet?sehir=istanbul&tur=park&yas=3-5&acik=1&lat=41.043&lng=29.009`

### 1. Filtre formu (tarayıcı)
- `web/components/explore/filters-form.tsx:174-179`: gerçek bir `<form method="get" action="/kesfet">`.
  JavaScript kapalıysa da çalışır (tarayıcı GET ile URL'yi değiştirir). GET → sayfa yenilense de güvenli, POST tekrarı yok.
- JavaScript açıkken: değişiklik olunca `parseFilters(new FormData(form))` (`:160-163`) →
  `navigate` → `router.replace(exploreViewHref(...))` (`web/components/explore/explore-view.tsx:97-109`, satır 107).
  **Durum (state) URL'de yaşar:** link paylaşılabilir, geri tuşu çalışır, sayfa yenilense aynı sonuç gelir.
- Telefonda filtreler alttan açılan bir panelde (bottom sheet): odak içeride tutulur, Escape kapatır (`filters-form.tsx:123-158`).
- "Yakınımda" butonu tarayıcı konumunu alır; koordinat URL'ye konmadan önce **3 ondalığa yuvarlanır (~100 m)**
  ki ev adresi URL'de görünmesin (`web/lib/filters.ts:51-57`).

### 2. Sunucuda sayfa üretimi (Next.js Server Component)
- `web/app/(tr)/kesfet/page.tsx:8-10` → `ExplorePage` (`web/views/explore-page.tsx:39-82`).
- `parseFilters(await searchParams)` (`:42`, tanım `web/lib/filters.ts:80-120`): URL **güvenilmez girdi** sayılır;
  bilinmeyen tür, bozuk koordinat, 1000'den büyük sayfa sessizce atılır.
- `getVenueList(filters, { revalidate: 0 })` (`:45`) → `web/lib/data.ts:46-59` → `apiGet('/venues', { params: filtersToApiParams(filters) })`.
- `filtersToApiParams` (`web/lib/filters.ts:147-167`): URL anahtarları (`sehir`, `yas`) API anahtarlarına (`city`, `ageFrom`/`ageTo`) çevrilir.
- `apiGet` (`web/lib/api-client.ts:42-64`): zaman aşımı (`AbortSignal.timeout`), hata sınıflandırma.
  API kapalıysa `data.ts:58` paketle gelen örnek veriye düşer ve sayfada "örnek veri" uyarısı gösterilir.
- Filtreli sayfalar `noindex` (`explore-page.tsx:35`): Google'ın sonsuz filtre kombinasyonunu indekslemesini engeller.

### 3. API: controller ve DTO
- `GET /api/v1/venues` → `api/modules/venues/venues.controller.ts:25-28`, `@Query() query: ListVenuesDto`.
  Bu uç **public** (guard yok), yalnızca global rate limit.
- `api/modules/venues/dto/list-venues.dto.ts:32-104`: her query parametresi bir kurala bağlanır:
  `lat` −90..90 (`:38-43`), `lng` −180..180 (`:45-50`), `radiusMeters` 100..100 000 (`:52-57`),
  `ageFrom/ageTo` 0..18 (`:67-79`), `venueType` izinli listeden (`:86-88`), `openNow` yalnızca `"true"` → `true` (`:100-103`).
  `@Type(() => Number)` query string'i sayıya çevirir (**variable binding**: HTTP girdisi → tipli nesne).
  Sayfalama `page ≥ 1`, `limit 1..100` (`api/common/dto/pagination.dto.ts:4-21`).
- Örtük dönüşüm bilerek kapalı (`api/main.ts:44-46`): yoksa `?openNow=false` string'i `true` olurdu.

### 4. Servis: iş kuralları + QueryBuilder + PostGIS
`api/modules/venues/venues.service.ts`:
- Kombinasyon kontrolleri (`:136-145`): `lat` var `lng` yok → 400; `sort=distance` konumsuz → 400; `ageFrom > ageTo` → 400.
- `applyListFilters` (`:162-205`): her filtre bir `andWhere` ve **bağlı parametre (bound parameter)**:
  - `v.status = :status` (`:163`) → yalnızca yayındaki mekanlar.
  - Tam metin arama `v.searchVector @@ to_tsquery('simple', :q)` (`:166-170`); girdi önce `toPrefixTsquery` ile
    yalnızca harf/rakamlara indirgenir ve her kelime önek (prefix) terimi olur: `"müze"` → `müze:*`, bu yüzden "Müzesi" de bulunur
    (`api/modules/search/prefix-tsquery.ts:18-25`). tsquery operatörleri (`& | ! :`) bu yüzden ayrıştırıcıya hiç ulaşamaz.
  - Yaş aralığı örtüşmesi (`:175-181`), tür (`:183`), şehir slug'ı (`:188`), fiyat.
  - **PostGIS yarıçap filtresi** `ST_DWithin(v.location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radius)` (`:195`, sabit `:25`).
    `geography` tipinde birim metredir ve GIST indeksi kullanılır (`migrations/003_venues.sql:48`).
  - "Şu an açık" (`:201-203`): her mekanın kendi saat dilimiyle (`now() AT TIME ZONE v.timezone`, `:29`) `venue_hours` alt sorgusu (`:35-50`).
- `buildListQuery` (`:207-238`):
  - Mesafe `ST_Distance(...)` (`:211`), kapak fotoğrafı ve "açık mı" **alt sorgu (subquery)** olarak aynı SQL içinde (`:212-227`)
    → 20 mekan için 20 ek sorgu yok (**N+1 yok**).
  - Sıralama: konum varsa en yakın, sonra puan (`:230-237`); `limit/offset` (`:238`).
- Liste ve toplam sayı paralel çalışır (`Promise.all`, `:147-150`), yanıt `{ items, page, limit, total, hasMore }` (`:152-158`).

**Neden burada ham SQL parçası var?** TypeORM'de `ST_DWithin` veya `to_tsquery` karşılığı yok. Ham SQL sadece
`where/select` ifadesi olarak QueryBuilder'a verilir; join, filtre birleştirme, sayfalama, parametre bağlama ORM'de kalır.
Her yer `// Raw SQL (allowed): <neden>` yorumuyla işaretli (`grep -rn "Raw SQL (allowed)" services/api/src`).
`${SEARCH_POINT}` bir **sabit** string'tir, kullanıcı girdisi değildir; kullanıcı değerleri her zaman `:lat`, `:lng`, `:radius` ile bağlanır.

### 5. Yanıt → ekran
- JSON satırları `toVenueSummary` (`venues.service.ts:97-120`) ile camelCase'e çevrilir.
- Next.js HTML'i üretir; `ExploreView` listeyi ve haritayı çizer.
- Harita `next/dynamic` ile yalnızca tarayıcıda yüklenir (`web/components/explore/explore-view.tsx:25`), MapLibre kütüphanesi
  de ihtiyaç olunca `import('maplibre-gl')` ile gelir (`web/components/venue-map.tsx:62`) → ilk yükleme hafif.
- Liste/harita geçişi veri değiştirmediği için sunucuya gitmez, yalnızca URL güncellenir (`explore-view.tsx:111-114`).

---

## (c) Fotoğraflı yorum → moderasyon (pending) → admin onayı → herkese açık

### 1. Yorum formu (tarayıcı) — mekan sayfası `/mekan/<slug>`
- "Yorum yaz" → giriş yoksa giriş sayfasına (`web/components/reviews/venue-reviews.tsx:100-104`).
- Form `web/components/reviews/review-form.tsx:111-159`:
  - Çift gönderim engeli (`:113`), istemci doğrulaması `validateReview` (`:114`), dosya tipi/boyut kontrolü (`web/lib/review-form.ts:11-13`, `:75-77`: 5 MB, JPEG/PNG/WebP, en fazla 4).
  - **Fotoğraf başına iki adım** (`:126-141`):
    1. `POST /uploads/review-photo` → imzalı yükleme URL'si (`:132`).
    2. Dosyayı doğrudan Supabase Storage'a `PUT` (`:133`, `web/lib/account-api.ts:154-166`). Dosya bizim API'den geçmez.
  - Sonra `POST /venues/:id/reviews` (`:149`) gövdede `photos: [publicUrl...]`.

### 2. API: yükleme bileti — `POST /uploads/review-photo`
- `api/modules/uploads/uploads.controller.ts:11` `JwtAuthGuard`, `:16` 10 istek/dk.
- DTO `api/modules/uploads/dto/review-photo-upload.dto.ts:5-11`: `venueId` UUID, `contentType` yalnızca 3 MIME tipinden biri.
- Servis `api/modules/uploads/uploads.service.ts:35-67`: onboarding şart (`:36`), mekan yayında mı (`:38-41`),
  yol **sunucu tarafından** üretilir: `<userId>/<venueId>/<rastgele-uuid>.<ext>` (`api/modules/uploads/review-photo-url.ts:18-24`).
  Bucket 5 MB ve MIME listesini kendisi de zorlar (`supabase/migrations/20261112000000_review_photos_bucket.sql`).

### 3. API: yorum oluşturma — `POST /venues/:venueId/reviews`
- Controller `api/modules/reviews/reviews.controller.ts:36-45`: `JwtAuthGuard` (`:37`), `@Throttle` 10/dk (`:38`),
  `ParseUUIDPipe` (`:41`): bozuk id → 400 (SQL'e hiç gitmez).
- DTO `api/modules/reviews/dto/create-review.dto.ts:17-67`: puanlar 1–5 tam sayı, yorum 20–4000 karakter (`:48-49`),
  en fazla 4 benzersiz fotoğraf URL'si (`:56-62`), tarih ISO formatında.
- Servis `api/modules/reviews/reviews.service.ts:292-336`:
  1. `requireOnboarded` (`:293`) → yaş kapısından geçmemişse 403.
  2. Mekan yayında mı (`:295-300`) → değilse 404.
  3. `assertReviewPhotos` (`:302`, tanım `:107-124`): her URL **bu kullanıcının bu mekan için** aldığı bir obje mi?
     (`review-photo-url.ts:52-68`, regex ile host, bucket, klasör kontrolü). Başkasının fotoğrafı veya dış link → 400 `invalid_photo_url`.
  4. **Otomatik metin moderasyonu** `moderateReviewText` (`:303`, `api/modules/reviews/review-moderation.ts:61-70`):
     link, e-posta, telefon numarası veya küfür listesinde kelime varsa yorum `pending`, yoksa `published`.
  5. **Transaction** (`:307-324`): `manager.insert(Review, ...)` (`:309`) + fotoğraflar her zaman `status: 'pending'` (`:198-226`, satır 221).
     Fotoğraf eklemede `ON CONFLICT DO NOTHING` (`:224`): aynı URL iki kez eklenmez.
  6. **Eşzamanlılık:** aynı kullanıcı aynı mekana iki sekmeden aynı anda yorum gönderirse ikisi de kontrolleri geçebilir,
     ama `reviews_venue_user_key` unique kısıtı ikinci INSERT'i reddeder (PostgreSQL hata kodu `23505`), API bunu
     **409 `review_exists`**'e çevirir (`:326-333`). Transaction geri alınır, yarım fotoğraf satırı kalmaz.
- Yanıt yazarın görünümüdür (fotoğraflar durumlarıyla, `authorView`, `:190-195`). Web formu kapatır, yorumu listeye
  koyar veya "onay bekliyor" mesajı gösterir (`venue-reviews.tsx:106-118`).
- Puan ortalaması ve yorum sayısı **veritabanı trigger'ı** ile güncellenir (`migrations/004_reviews.sql:51-86`), yalnızca `published` yorumlar sayılır. Trigger fonksiyonu önce mekan
  satırını `FOR NO KEY UPDATE` ile kilitler (`migrations/014_venue_rating_lock.sql:22`): iki kişi aynı mekana aynı anda yorum yazsa
  da ortalama ve sayı doğru kalır (ayrıntı `03-kriterler.md` §7).

### 4. Public görünüm — onay öncesi
- `GET /venues/:id/reviews` → `listForVenue` (`reviews.service.ts:228-255`): yalnızca `status = 'published'` yorumlar (`:235`)
  ve yalnızca `approved` fotoğraflar (`PHOTO_STATUSES.public`, `:76-79`; `withPhotos` `:168-187`).
- `withPhotos` tüm sayfanın fotoğraflarını **tek** `IN (...)` sorgusuyla alır → N+1 yok.
- Sonuç: metni temiz yorum hemen görünür ama fotoğrafı admin onaylayana kadar görünmez; metni şüpheli yorum hiç görünmez.

### 5. Admin onayı — `/yonetim` (`/en/admin`)
- Web: `web/proxy.ts:22` oturumu kontrol eder; panel `web/components/admin/admin-panels.tsx`.
  "Onayla" tek tık (`:268`, `:339`); "Reddet" bir onay diyaloğu açar (`:279-292`, `:359-370`, `web/components/admin/admin-dialogs.tsx:26-73`).
- API: `api/modules/admin/admin.controller.ts:30-31` → `@UseGuards(JwtAuthGuard, AdminGuard)`.
  `AdminGuard` (`api/modules/admin/admin.guard.ts:20-32`) rolü **token'dan değil veritabanından** okur: rol değişikliği
  hemen etkili olur, token'da sahte rol işe yaramaz. Admin değilse 403 `admin_required`.
- Yorum kararı `decideReview` (`api/modules/admin/admin.service.ts:335-351`): transaction içinde durumu `published`/`rejected`
  yapar ve `moderation_actions` tablosuna denetim kaydı (audit log) yazar (`:341-349`). Trigger ortalamayı günceller.
- Fotoğraf kararı `decidePhoto` (`:391-421`):
  - `SELECT ... FOR UPDATE OF p` (`setLock('pessimistic_write', undefined, ['p'])`, `:400-406`).
  - Reddedilmiş (dosyası silinmiş) fotoğraf onaylanamaz → 409 `photo_rejected` (`:408-414`).
  - Red → transaction commit'ten **sonra** storage dosyası silinir (`:419`).
  - **Neden kilit?** İki admin aynı fotoğrafa aynı anda biri "onayla" biri "reddet" derse: ikincisi bekler, ilkinin sonucunu görür.
    Dosyası silinmiş bir fotoğrafın "onaylı" görünmesi imkansız. Ters sıra (önce onay, sonra red) ise bilerek izinlidir:
    red, onayı geri alır ve dosyayı siler (kod yalnızca `approve` + `rejected` durumunu engeller, `:408`). Bu iki sıra
    `services/api/scripts/e2e-concurrency.mjs` senaryo b'de canlı denenir.

### 6. Artık herkese açık
- Bir sonraki `GET /venues/:id/reviews` fotoğrafı `approved` olarak döner.
- **Dikkat (önbellek):** public yorum listesi sunucuda çekilir ve önbelleklenir: `getVenueReviews` `revalidate: 300`
  (`web/lib/data.ts:85-88`), sayfa `revalidate = 3600` (`web/app/(tr)/mekan/[slug]/page.tsx:4`). Yani canlı (production build)
  ortamda yeni onaylanan içerik birkaç dakika gecikmeyle görünebilir. Yazarın kendi yorumu ise her zaman taze gelir:
  `accountApi.myReviews()` `cache: 'no-store'` ile çağrılır (`web/components/reviews/venue-reviews.tsx:67-81`, `web/lib/account-api.ts:72`)
  ve fotoğraf durum rozetleri (bekliyor / onaylı) hesap sayfasında da görünür.
