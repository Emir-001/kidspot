# 03 — Ders kriterleri → kodda nerede?

Her satır: **nerede** (dosya:satır) + **sesli söyleyebileceğin 2–3 cümle (İngilizce)** + gerekirse Türkçe not.
Kısaltmalar: `web/` = `apps/web/src/`, `api/` = `services/api/src/`.

## Özet tablo

| Kriter | Durum | Ana kanıt |
|---|---|---|
| ORM (ham SQL yalnızca gerekli yerde) | Var | `api/database/entities/*`, `api/database/data-source.ts`, `docs/ORM.md` |
| Geri alınamaz işlemde onay diyaloğu | Var | `web/components/confirm-dialog.tsx`, 3 kullanım yeri |
| Değişken bağlama (variable binding) | Var | QueryBuilder `:param`, DTO'lar, URL ↔ filtre |
| Doğrulama (validation) | Var, 3 katman | İstemci + DTO + DB CHECK/UNIQUE |
| Post/Redirect/Get | Klasik PRG yok (SPA/API mimarisi); eşdeğer korumalar var | Aşağıda dürüst açıklama |
| Şifre yönetimi | Var (Supabase GoTrue) | `supabase/config.toml:186-190`, `web/lib/auth/password-rules.ts` |
| Eşzamanlı veri erişimi | Var: pesimistik **ve** optimistik kilit + 5 diğer mekanizma; canlı yarış testleriyle doğrulandı | transaction, `FOR UPDATE`, `version` sütunu, UNIQUE, atomik sayaç, trigger'da satır kilidi, advisory lock; `scripts/e2e-concurrency.mjs`, `scripts/race-rating.mjs` |
| Mobil deneyim | Var (web/PWA); Flutter yarım | alt menü, bottom sheet, tam ekran harita, safe-area |

---

## 1. ORM

**Nerede**
- 12 entity sınıfı: `api/database/entities/` (ör. `review.entity.ts:23-35`: `@Entity`, `@Unique`, `@Check`; `venue.entity.ts:75` PostGIS `geography` sütunu, `:172` `@VersionColumn`).
- DataSource: `api/database/data-source.ts:17-39` — `synchronize: false` (`:28`), tek havuz `poolSize` (`:34`).
- Global modül: `api/database/database.module.ts:16-19` (`TypeOrmModule.forRootAsync`, `forFeature(ENTITIES)`).
- Repository örneği: `api/modules/users/users.service.ts:47` (`findOneBy({ id, deletedAt: IsNull() })`).
- QueryBuilder örneği: `api/modules/venues/venues.service.ts:162-238`.
- Şema kontrolü: `npm run db:check-entities --workspace @kidspot/api` (`api/database/check-entities.ts`), CI'da çalışır.

**Ham SQL nerede, neden** (her yer `// Raw SQL (allowed): <neden>` ile işaretli):
- PostGIS: `ST_DWithin`, `ST_Distance`, `ST_MakePoint`, `ST_X/ST_Y` (`venues.service.ts:25, 70, 195, 211`).
- Tam metin arama: `to_tsquery`, `ts_rank` (`venues.service.ts:170`, `api/modules/search/search.service.ts:12-14`; girdi önce `toPrefixTsquery` ile temizlenir, `api/modules/search/prefix-tsquery.ts:18-25`).
- Advisory lock: `pg_try_advisory_lock` (`api/database/database.service.ts:37-38, 45-46`).
- Sağlık kontrolü `SELECT 1` (`database.service.ts:24-25`), migration/seed/CLI scriptleri.

**Söyle:** "All application data access goes through TypeORM: entities, repositories and the query builder.
Raw SQL is used only where TypeORM has no equivalent — PostGIS distance functions, PostgreSQL full-text search and
advisory locks — and even there it is a fragment inside the query builder with bound parameters. Every raw fragment is
marked with a 'Raw SQL (allowed)' comment so you can grep all of them."

**Not:** Şemanın kaynağı SQL migration'ları, TypeORM değil. Bunu "trigger, generated column, kısmi indeks gibi PostgreSQL
özelliklerini tam kontrol etmek için" diye açıkla. `db:check-entities` ikisinin ayrışmadığını garanti eder.

---

## 2. Geri alınamaz işlemler için onay diyaloğu (confirmation dialogs)

**Bileşen:** `web/components/confirm-dialog.tsx:25-90` — yerel `<dialog>` + `showModal()`: odak içeride kalır, Escape iptal
eder, arka plan etkisizdir, iptal butonu varsayılan odakta (`autoFocus`, `:74`).

**Kullanıldığı yerler:**
| İşlem | Nerede | Ek koruma |
|---|---|---|
| Hesabı silme | `web/components/account/account-view.tsx:337-363` | "Anladım" kutusu işaretlenmeden onay butonu kapalı (`confirmDisabled={!deleteAck}`, `:344`) |
| Yorumu silme (hesap sayfası) | `account-view.tsx:365-380` | `danger` stil |
| Yorumu silme (mekan sayfası) | `web/components/reviews/venue-reviews.tsx:307-320` | |
| Admin: yorum/foto reddi, mekan reddi/askıya alma, şikayette içerik kaldırma | `web/components/admin/admin-dialogs.tsx:26-73`, kullanım `admin-panels.tsx:279, 359, 470, 576` | Opsiyonel moderatör notu |

**Bilinçli olarak diyalogsuz:** admin "Onayla"/"Yayınla"/"Şikayeti kapat" tek tık (`admin-panels.tsx:268, 339, 459, 558`),
çünkü geri alınabilir (onaylanan içerik sonra reddedilebilir/askıya alınabilir). Reddedilen foto ise storage'dan silinir → geri alınamaz → diyalog var.

**Söyle:** "Every destructive action — deleting the account, deleting a review, and moderation decisions that remove
content — goes through a modal confirmation dialog built on the native dialog element. Account deletion even requires
ticking an 'I understand' box first. Approvals are one-click because they are reversible."

---

## 3. Değişken bağlama (variable binding)

Üç anlamda var; hocanın kastettiği büyük ihtimalle **SQL parametre bağlama**, ama üçünü de bil:

**a) SQL'de bağlı parametreler (bound parameters / prepared statement parametreleri)**
- `qb.andWhere('v.venueType = :venueType', { venueType: dto.venueType })` (`venues.service.ts:183`). TypeORM `:venueType`'ı
  PostgreSQL'e `$1` olarak gönderir; değer SQL metnine hiç yapıştırılmaz.
- PostGIS: `ST_MakePoint(:lng, :lat)` + `{ lng, lat, radius }` (`venues.service.ts:195-199`).
- Ham `pg` kullanan scriptler de `$1`: `api/database/grant-admin.ts:30-33`, `database.service.ts:38`.
- `${SEARCH_POINT}` gibi şablon (template literal) kullanımları **sabit** SQL parçalarıdır; kullanıcı girdisi değildir.

**b) HTTP girdisi → tipli DTO nesnesi (request binding)**
- `@Body() dto: CreateReviewDto`, `@Query() query: ListVenuesDto`, `@Param('id', new ParseUUIDPipe()) id`
  (`api/modules/reviews/reviews.controller.ts:39-45`, `api/modules/venues/venues.controller.ts:25-28`).
- `ValidationPipe({ transform: true })` (`api/main.ts:40-47`) JSON'u sınıf örneğine çevirir. Sorgu parametrelerinde `@Type(() => Number)`
  string → sayı (`list-venues.dto.ts:39`); gövdede (body) `@ToNumber()` yalnızca sayısal string'i çevirir, `true`/dizi olduğu gibi kalır
  ve `@IsInt` reddeder (`api/common/validation/body-fields.ts:21-33`).

**c) URL ↔ arayüz durumu (web)**
- `parseFilters` / `filtersToQueryString` / `filtersToApiParams` (`web/lib/filters.ts:80-167`): URL parametreleri filtre
  nesnesine, filtre nesnesi API parametrelerine bağlanır. Form alanlarının `name`'i URL anahtarıdır (`filters-form.tsx:204, 259, 277...`).

**Söyle:** "User input never becomes part of the SQL text. The query builder uses named parameters like `:venueType`,
which the driver sends separately as `$1`, `$2`. On the HTTP side, NestJS binds the request body and query string to
typed DTO classes, and on the web side the filter form is bound to the URL."

---

## 4. Doğrulama (validation) — üç katman

| Katman | Ne | Nerede |
|---|---|---|
| 1. İstemci (kullanıcı deneyimi) | Anında hata mesajı, ilk hatalı alana odak | `web/lib/auth/signup.ts:81-109`, `web/lib/review-form.ts`, `web/lib/filters.ts:80-120` |
| 2. API (güvenlik sınırı) | `class-validator` DTO'ları; `whitelist` (bilinmeyen alan atılır), `forbidNonWhitelisted` (bilinmeyen alan → 400), `transform` | `api/main.ts:40-47`; ör. `api/modules/reviews/dto/create-review.dto.ts:17-67`, `api/modules/auth/dto/auth-sync.dto.ts:16-52` |
| 2a. `null` ve yanlış tip | `@IsOptional()` `null`'u da atlar → NOT NULL sütunda 500 veya yanlış yorum. `@IsOptionalNonNull()`: alan gönderilmeyebilir ama `null` → 400. `@ToNumber()`: `"2"` → 2, `true`/`[3]` → 400 (eski `@Type(() => Number)` bunları 1 ve 3 yapıyordu) | `api/common/validation/body-fields.ts:14-19, 29-33`; kullanım `reviews/dto/update-review.dto.ts:25, 54, 64`, `venues/dto/update-venue.dto.ts`, `users/dto/update-profile.dto.ts:12`, `auth/dto/auth-sync.dto.ts:43`; testler `body-fields.spec.ts`, canlı `services/api/scripts/e2e-validation.mjs` (11 kontrol, ALL CHECKS PASSED) |
| 2b. API iş kuralları | Birden çok alana bağlı kurallar | `venues.service.ts:136-145` (lat+lng birlikte, ageFrom ≤ ageTo), `reviews.service.ts:107-124` (foto URL sahipliği) |
| 2c. Özel pipe'lar | `ParseUUIDPipe`, `NoNullBytesPipe` | `reviews.controller.ts:41`, `api/common/pipes/no-null-bytes.pipe.ts` |
| 3. Veritabanı (son savunma hattı) | `CHECK`, `NOT NULL`, `UNIQUE`, FK | `migrations/004_reviews.sql:7-11` (puan 1–5, yorum 20–4000), `migrations/008_review_one_per_user.sql:9` |
| Ortam (env) | Açılışta eksik/yanlış env → uygulama başlamaz | `api/config/env.ts:28-68`, `api/main.ts:15-18` |

Örnek: yorum uzunluğu 20–4000 hem DTO'da (`create-review.dto.ts:48-49`) hem DB'de (`004_reviews.sql:11`).
Örnek: KVKK onayı hem DTO'da `@Equals(true)` hem DB'de `CHECK (consent = TRUE)` (bekleme listesi, README "Schema decisions").

**Söyle:** "Validation happens in three layers. The browser validates for user experience only. The API is the real
boundary: every request body and query string is a DTO class with class-validator rules, and unknown fields are
rejected. Finally the database has CHECK and UNIQUE constraints, so even a bug in the API cannot store invalid data."

---

## 5. Post/Redirect/Get (PRG) — dürüst açıklama

**Durum:** Klasik PRG (sunucu POST alır, 303 redirect döner, tarayıcı GET yapar) bu projede **yok**, çünkü mimari farklı:
tarayıcı hiçbir zaman HTML formunu sunucuya POST etmez. Bütün yazma formları `event.preventDefault()` yapar ve veriyi
`fetch` ile JSON olarak API'ye gönderir (`sign-up-form.tsx:72`, `sign-in-form.tsx:53`, `review-form.tsx:112`). Next.js
"server action" da yok (`'use server'` hiçbir dosyada geçmiyor). Bu yüzden tarayıcı geçmişinde bir POST isteği bulunmaz
ve F5 / geri tuşu "formu yeniden gönder?" uyarısı çıkaramaz. PRG'nin çözdüğü problem (yenilemede çift kayıt) bu mimaride oluşmaz.

**PRG'nin amacına hizmet eden eşdeğer korumalar (kodda var):**
| Koruma | Nerede |
|---|---|
| Başarılı işlemden sonra **yönlendirme** (`router.replace` = geçmişe kayıt eklemeden yeni sayfaya geçiş) + `router.refresh()` (sunucu verisini tazele) | giriş `sign-in-form.tsx:42-45`, kayıt `sign-up-form.tsx:114-115`, e-posta dönüşü `auth-callback.tsx:82-83`, onboarding `auth-callback.tsx:96-99` |
| Okuma işlemleri **GET** ve durum URL'de: filtre formu gerçek `method="get"` (yenilemek güvenli) | `filters-form.tsx:174-176`, `explore-view.tsx:107` |
| Çift tıklama engeli: gönderim sürerken handler erken çıkar + buton `disabled` | `sign-up-form.tsx:73, 236`, `review-form.tsx:113`, `sign-in-form.tsx:54` |
| Sunucu tarafında **idempotency** (aynı istek iki kez gelse de tek sonuç): unique kısıt → 409 veya `ON CONFLICT DO NOTHING` | yorum `reviews.service.ts:326-333` (409 `review_exists`), faydalı oyu `:461-471` (ikinci oy sessizce yok sayılır), şikayet `:511-519` (409 `already_reported`), bekleme listesi `api/modules/waitlist/waitlist.service.ts:36` (409), profil senkronu `auth.service.ts:79-94` |
| Yazma işleminden sonra arayüz sunucunun döndürdüğü kayıtla güncellenir (yeniden POST gerekmez) | `venue-reviews.tsx:106-118` |

**Söyle:** "Classic PRG solves the problem of a browser re-submitting a POST on refresh. In KidSpot the browser never
submits a form with POST: all forms call `preventDefault` and send JSON with fetch, so there is no POST in the history
to repeat. After a successful sign-in or sign-up we navigate with `router.replace`, which is the client-side equivalent
of the redirect, and read-only searches are plain GET forms with the state in the URL. On top of that, the server is
idempotent where it matters: a duplicate review hits a unique constraint and returns 409."

**Not:** Hoca "o zaman PRG yok mu?" derse: "Not in the classic server-rendered form, because there is no server-side form
POST. The goal of PRG — no duplicate submission on refresh or back — is covered by the points above." Uydurma yapma.

---

## 6. Şifre yönetimi (password management)

**Kim hash'liyor?** Bizim kodumuz değil: **Supabase Auth (GoTrue)**. Şifre tarayıcıdan doğrudan GoTrue'ya gider
(`sign-up-form.tsx:99` `supabase.auth.signUp`, `sign-in-form.tsx:85` `signInWithPassword`). Bizim API şifreyi hiç almaz,
hiç saklamaz. Loglarda `password` alanı ayrıca maskelenir (`api/observability/logging.ts:72`, README "Gözlemlenebilirlik").

**Nasıl hash'leniyor?**
- GoTrue şifreyi **bcrypt** ile hash'leyip Supabase'in kendi veritabanında `auth.users.encrypted_password` sütununa yazar.
  Yerel stack'te **doğrulandı**: bu sütun `$2a$` ile başlıyor. Studio'da (`http://127.0.0.1:54323` → Table editor → `auth` şeması →
  `users`) gösterebilirsin (`$2a$` = bcrypt, ardından maliyet faktörü (cost factor), ardından 22 karakter tuz (salt) + hash).
- **Tuz (salt):** bcrypt her şifre için rastgele bir tuz üretir ve hash'in içine gömer. Aynı şifreyi kullanan iki kullanıcının hash'i
  farklıdır; önceden hesaplanmış tablolar (rainbow tables) işe yaramaz.
- **Neden MD5/SHA-256 değil?** Onlar **hızlı** olmak için tasarlandı: bir GPU saniyede milyarlarca SHA-256 hesaplar, sızan bir
  veritabanında kaba kuvvet (brute force) çok kolaylaşır. bcrypt bilerek **yavaştır** ve maliyet faktörüyle yavaşlığı ayarlanabilir.
  MD5 ayrıca çakışma (collision) açısından kırık. (Argon2/scrypt de iyi seçeneklerdir; bcrypt GoTrue'nun seçimi.)
- **72 bayt sınırı:** bcrypt ilk 72 bayttan sonrasını yok sayar; bu yüzden kayıt formunda `maxLength={72}` (`sign-up-form.tsx:199`).

**Şifre politikası (en az 8 + küçük + büyük harf + rakam)**
- **Sunucuda zorunlu:** `supabase/config.toml:186` `minimum_password_length = 8`, `:190` `password_requirements = "lower_upper_letters_digits"`.
  Kurala uymayan şifre GoTrue tarafından `weak_password` hatasıyla reddedilir; istemciyi atlayıp doğrudan GoTrue API'sine
  istek atan biri de bunu aşamaz.
- **İstemcide aynası:** `web/lib/auth/password-rules.ts:8-34` (yalnızca ASCII harfleri sayar, çünkü GoTrue de öyle yapıyor — `:4-6`),
  canlı kural ipuçları `web/components/auth/password-rules-hint.tsx`, güç göstergesi `web/lib/auth/signup.ts:42-48`.
- Canlı (Supabase Cloud) projesinde aynı ayar panelden yapılmalı (`supabase/config.toml:185` yorumu, `docs/DEPLOY.md`).

**Diğer şifre konuları**
- **E-posta doğrulama zorunlu** (`config.toml:233`), link 24 saat (`:248`).
- **Şifremi unuttum:** `web/components/auth/forgot-password-form.tsx:59-60` (`resetPasswordForEmail`) → e-posta → `/auth/callback?type=recovery`
  → `/sifre-yenile` → `changePassword` (`web/lib/auth/password.ts:136-155`). Kayıtlı olmayan e-postaya da aynı "e-posta gönderildi"
  cevabı verilir, hesap var mı yok mu sızmaz (account enumeration yok): `forgot-password-form.tsx:62-72`, sihirli link için `sign-in-form.tsx:79-82`.
- **Şifre değiştirme (hesap sayfası):** önce **mevcut şifre** sorulur ve `signInWithPassword` ile doğrulanır (`web/lib/auth/password.ts:107-122`,
  form `web/components/account/change-password.tsx:56-71`); yeni şifre eskisiyle aynı olamaz (`password.ts:41-53`). Başarıdan sonra
  diğer cihazlardaki oturumlar kapatılır (`password.ts:150`, `signOut({ scope: 'others' })`). Google/Apple ile açılmış, şifresi
  olmayan hesaplarda mevcut şifre alanı gösterilmez (`password.ts:59-63, 91`).
- **Kaba kuvvet koruması:** GoTrue IP başına 5 dakikada 30 giriş/kayıt (`config.toml:212`).
- **Token:** erişim token'ı 1 saat (`config.toml:168`), refresh token rotasyonu açık (`:174`).
- **Zayıf nokta (sorulursa dürüst ol):** mevcut şifre kontrolü **istemci tarafında** yapılıyor. GoTrue'nun `updateUser({ password })`
  çağrısı sunucuda mevcut şifreyi istemiyor (`secure_password_change = false`, `config.toml:234-238`; `password.ts:131-135` yorumu).
  Yani geçerli bir oturum token'ını ele geçiren biri, bizim formu kullanmadan doğrudan GoTrue API'sine şifre değiştirme isteği
  atabilir. Sunucu tarafında zorlamak için Supabase'in `secure_password_change` ayarı + yeniden kimlik doğrulama nonce akışı
  (`reauthenticate()`) gerekir; bu henüz yok. (`05-soru-cevap.md` soru 46.)

**Söyle:** "We never store or even see passwords. Sign-up goes straight from the browser to Supabase Auth, which hashes
the password with bcrypt — a slow, salted algorithm designed for passwords, unlike MD5 or SHA which are fast and therefore
easy to brute-force. The password policy — at least eight characters with lower case, upper case and a digit — is
enforced on the server in the Supabase config, and mirrored in the browser only for instant feedback."

---

## 7. Eşzamanlı veri erişimi (concurrent data access) — EN ÖNEMLİ KRİTER

Pesimistik **ve** optimistik kilit dahil yedi mekanizma. Transaction izolasyon seviyesi hiçbir yerde değiştirilmiyor → PostgreSQL varsayılanı **READ COMMITTED**
(`grep -rn "isolation" services/api/src` boş döner).

| # | Mekanizma | Senaryo | Nerede |
|---|---|---|---|
| 1 | **Transaction** (hep ya da hiç) | Admin kararı + denetim kaydı birlikte yazılır | `api/modules/admin/admin.service.ts:341-349` |
| 2 | **Pesimistik kilit** `SELECT ... FOR UPDATE` (`setLock('pessimistic_write')`) | İki admin aynı şikayeti/fotoğrafı aynı anda karara bağlar | `admin.service.ts:546-563` (şikayet), `:397-414` (foto, `FOR UPDATE OF p`), `api/modules/auth/auth.service.ts:98-103` (profil) |
| 3 | **UNIQUE kısıt + 23505 → 409** | Aynı kullanıcı aynı mekana iki sekmeden aynı anda yorum | `migrations/008_review_one_per_user.sql:9`, `api/modules/reviews/reviews.service.ts:307-333` |
| 3b | **`INSERT ... ON CONFLICT DO NOTHING`** (`.orIgnore()`) | Çift tık "faydalı"; iki sekmede ilk giriş | `reviews.service.ts:461-471`, `auth.service.ts:79-94` |
| 4 | **Atomik sayaç** `SET helpful_count = helpful_count + 1` | 100 kişi aynı anda "faydalı" der → sayaç tam 100 artar | `reviews.service.ts:474-480` |
| 4b | **Koşullu UPDATE** (`WHERE deleted_at IS NULL`) | Hesap silme iki kez aynı anda | `api/modules/users/users.service.ts:118-140` |
| 2b | **Trigger içinde satır kilidi** `FOR NO KEY UPDATE` | İki veli aynı mekana aynı anda yorum yazar → puan ortalaması/sayısı doğru kalır | `migrations/014_venue_rating_lock.sql:19-36` (kilit `:22`) |
| 6 | **Optimistik kilit** (`version` sütunu, `@VersionColumn`) | Mekan sahibi ve admin aynı mekanı aynı anda düzenler → biri `200`, diğeri `409 version_conflict` | `migrations/015_venue_version.sql:8`, `api/database/entities/venue.entity.ts:172`, `api/modules/venues/dto/update-venue.dto.ts:24-31`, `api/modules/venues/venues.service.ts:482-497` |
| 5 | **Advisory lock** `pg_try_advisory_lock` | İki API instance'ı veya API + CLI aynı anda purge işini başlatır | `api/database/database.service.ts:34-51`, `api/modules/purge/purge.service.ts:56-63` |

**Hangi yerde pesimistik, hangi yerde optimistik — neden?**
- **Pesimistik** (`FOR UPDATE`): moderasyon kararları ve puan trigger'ı. İşlem milisaniyeler sürer, çakışmanın sonucu ağırdır
  (silinen dosya onaylı görünmemeli, sayaç kaybolmamalı). İkinci tarafı kısa süre bekletmek, ona hata verip tekrar denetmekten basit.
- **Optimistik** (`version`): mekan düzenleme (`PATCH /venues/:id`). Kullanıcı formu açıp dakikalarca düşünebilir; o süre boyunca
  satırı kilitlemek imkansız. Bunun yerine istemci yüklediği `version`'ı geri gönderir; tek bir koşullu UPDATE
  (`... SET version = version + 1 WHERE id = :id AND version = :version`, `venues.service.ts:485-490`) yalnızca kimse araya
  girmediyse yazar, yoksa `409 version_conflict` (`:491-497`). `version` gönderilmezse DTO 400 döner (`update-venue.dto.ts:28-31`).
  Mekan detayı `version`'ı döndürür (`venues.service.ts:290`, `:396-397`).
- **Not:** Web'de mekan düzenleme ekranı **yok**; optimistik kilit API seviyesinde (Postman/curl veya ileride sahip paneli).
- **Trigger kilidi neden `FOR UPDATE` değil `FOR NO KEY UPDATE`?** Yorum INSERT'i, `reviews.venue_id` yabancı anahtarı yüzünden mekan
  satırında zaten `FOR KEY SHARE` kilidi tutar. `FOR UPDATE` bununla çakışır: iki eş zamanlı yorum birbirinin `KEY SHARE`'ini bekler
  → deadlock. `FOR NO KEY UPDATE` `KEY SHARE` ile çakışmaz, yalnızca kendisiyle çakışır; yazarları sıraya sokar, yeni deadlock
  üretmez (`014_venue_rating_lock.sql:14-18`; `docs/ORM.md:267-286`, `FOR UPDATE` denemesi `deadlock detected` verdi).

**Canlı doğrulama:** `node services/api/scripts/e2e-concurrency.mjs` 5 yarış senaryosunu 5'er kez çalıştırır, hepsi PASS
(ayrıntı `04-demo-senaryosu.md` adım 8). `node services/api/scripts/race-rating.mjs`: migration 014'ten önce 20 turun 0'ı doğru,
sonra 20/20 (`docs/ORM.md:283-286`). Optimistik kilit: aynı `version` ile eş zamanlı iki `PATCH`, 20 turun 20'sinde bir `200` +
bir `409` (`docs/ORM.md:300-301`).

Senaryoların uzun anlatımı: `docs/ORM.md:265-349` ve `05-soru-cevap.md`.

---

## 8. Mobil deneyim (hocanın özel isteği)

**Web (PWA) — sunumda gösterilecek olan bu:**
| Özellik | Nerede |
|---|---|
| Telefonda alt sekme çubuğu (Ana sayfa / Keşfet / Harita / Hesap), çentik/ana ekran çubuğu için safe-area boşluğu | `web/components/bottom-nav.tsx:51-87`, `:66` |
| Kenardan kenara ekran (`viewport-fit=cover`) + açık/koyu tema rengi | `web/views/root-shell.tsx:51-60` |
| Filtreler telefonda alttan açılan panel (bottom sheet), odak tuzağı, Escape ile kapanır, arka plan kaydırması kilitli | `web/components/explore/filters-form.tsx:88-158` |
| Telefonda harita tam ekran görünümü, URL'den derin link (`?gorunum=harita`) | `web/lib/filters.ts:181-199`, `explore-view.tsx:248-258` |
| Dokunma hedefleri en az 44 px (`min-height: 2.75rem`) | `web/app/globals.css:161-167` |
| Input yazı boyutu ≥ 16 px → iOS odaklanınca sayfayı büyütmez | `globals.css:267` |
| Dokunma gecikmesi yok (`touch-action: manipulation`), gri dokunma flaşı yok | `globals.css:100-111` |
| Klavye türleri (`inputMode="email"`, `autoComplete`) | `sign-up-form.tsx:172-174` |
| Ana ekrana kurulabilir: web manifest (TR ve EN ayrı), maskable ikonlar, `display: standalone`, iOS meta etiketleri | `web/lib/web-manifest.ts:16-39`, `web/app/site.webmanifest/route.ts`, `root-shell.tsx:45-47` |
| Haritayı yalnızca gerekince yükleme (ağır kütüphane ilk yüklemede gelmez) | `explore-view.tsx:25`, `venue-map.tsx:62` |
| Hareket azaltma tercihine saygı (`prefers-reduced-motion`), koyu mod | `globals.css:40, 390-403` |

**Dürüst sınırlar:**
- **Service worker yok** → çevrimdışı (offline) çalışma yok; PWA "kurulabilir" ama offline değil (`grep -rn serviceWorker apps/web/src` boş).
- **Flutter mobil uygulaması (`apps/mobile`) yarım**: yalnızca liste ekranı var (`EKSIKLER.md:341`). Gelecek iş olarak anlat.

**Söyle:** "The lecturer asked for a top-notch mobile experience, so the web app is designed phone-first: a bottom tab
bar like a native app, filters in a bottom sheet, a full-screen map view, 44-pixel touch targets, safe-area padding for
the notch, and 16-pixel inputs so iOS does not zoom. It is installable as a PWA. It does not work offline yet — there is
no service worker — and the native Flutter app is future work."
