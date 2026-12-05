# KidSpot — Eksikler ve Yapılacaklar (17 Kasım 2026 taraması)

İki keşif ajanı (API/altyapı ve web/mobil) salt-okunur tarama yaptı; yüksek öncelikli bulgular elle doğrulandı. Yol haritası: `../web.md`.

## 🔴 Yüksek öncelik (yayına çıkmadan önce şart)

### Yasal ve güvenlik
- [x] **Bekleyen (pending) mekanlar detay sayfasından okunabiliyor** — onaylanmamış içerik public görünüyor. `services/api/src/modules/venues/venues.service.ts:273`
- [x] **Seed'in prod'da çalışmasını engelleyen koruma yok** — test kullanıcıları ve `owner@kidspot.dev` canlıya yazılabilir. `services/api/src/database/seed.ts`
- [x] **30 günlük kalıcı silme (purge) işi yok** — `deletion_requests` yalnızca yazılıyor, okuyan yok (KVKK/GDPR madde 17). Eklendi: `npm run purge:deletions` CLI + günlük cron (`PURGE_JOB_ENABLED`, advisory lock); storage → auth → `users` hard delete, yarım kalanlar tekrar denenir; istek satırı denetim izi olarak kalır (migration 013). `services/api/src/modules/purge/`
- [x] **Moderasyon/admin uçları yok** — `reports` tablosu hiç okunmuyor; `pending` yorumlar ve mekanlar için onay/ret yolu yok; rol atama yolu yok. Eklendi: `/admin/*` (özet, yorum/foto/mekan kararları, rapor çözme, rol atama), `moderation_actions` denetim tablosu, `npm run admin:grant`. `services/api/src/modules/admin/`
- [x] **Fotoğraf moderasyonu yok** — manuel kuyruk eklendi: foto başına durum (`review_photos`, yeni foto `pending`), public uçlar yalnızca `approved` döner, admin onay/ret (ret → storage'dan silinir), `POST /review-photos/:id/report` ile foto şikâyeti. Çocuk yüzü otomatik tespiti ayrı madde olarak aşağıda açık.
- [ ] **Yorum fotoğraflarında otomatik çocuk yüzü tespiti/bulanıklaştırma yok** — yalnızca manuel kuyruk var (yol haritası §14 #7). Ayrıca `review-photos` bucket'ı public: onay beklerken URL'yi bilen açabilir (tahmin edilemez UUID yolu tek koruma); private bucket + imzalı URL değerlendirilmeli. `supabase/migrations/20261112000000_review_photos_bucket.sql`
- [x] **Web'de güvenlik başlıkları yok** — CSP, HSTS (yalnızca prod), X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy `apps/web/next.config.ts` içinde eklendi. Not: sayfalar statik olduğundan nonce yok; `script-src` `'unsafe-inline'` içeriyor (gerekçe config'de yorumlu).
- [ ] **Yaş politikası ile yol haritası çelişiyor** — kod 18+ yalnızca yetişkin; yol haritası §14 ebeveyn onayı akışı istiyor. Karar verilip yol haritası/gizlilik metni ona göre güncellenmeli.

### Altyapı
- [x] **CI yok** — `.github/workflows/ci.yml`: api/web lint+test+build, migration up/down/up + seed, mobile analyze+test, docker build.
- [x] **API için Dockerfile / deploy tanımı yok** — `services/api/Dockerfile`, `.dockerignore`, compose `api` profili, README "Deploy".

### Ürün (MVP kapsamı)
- [x] **Şifremi unuttum / şifre sıfırlama yok.** `apps/web/src/components/auth/sign-in-form.tsx`
- [ ] **Google ve Apple ile giriş: kod hazır, kurulum docs/AUTH-PROVIDERS.md'de, anahtarlar bekleniyor** — iOS mağazası için Apple Sign-In zorunlu. `supabase/config.toml:334,342`
- [ ] **Mobil uygulama MVP'nin çok gerisinde** — yalnızca liste ekranı var; harita, filtre, detay, giriş, yorum, push yok. Model güncel API'ye uymuyor (`slug`, `district`, `categoryRatings`, `ageFrom/ageTo` yok). `apps/mobile/lib/`
- [ ] **Android applicationId ve release imzası şablon.** `apps/mobile/android/app/build.gradle.kts:18,30`

## 🟠 Orta öncelik

### API
- [x] `trust proxy` ayarı yok — reverse proxy arkasında tüm istemciler tek IP sayılır, rate limit bozulur. `services/api/src/main.ts`
- [ ] Rate limit sayaçları bellekte — birden fazla instance'ta çalışmaz; Redis'e taşınmalı. `services/api/src/common/rate-limits.ts`
- [ ] Redis ve Meilisearch container'ları açılıyor ama API kullanmıyor; `.env.example`'daki REDIS_URL/MEILI_* okunmuyor.
- [x] Yorum silinince fotoğrafları storage'da kalıyor (yetim dosya). `reviews.service.ts:303`
- [x] JWT `iss` (issuer) doğrulanmıyor. `supabase-jwt.service.ts:94`
- [x] `DEV_AUTH_BYPASS` yalnızca `NODE_ENV !== 'production'` ile korunuyor; prod'da NODE_ENV unutulursa kimlik taklidi açık kalır. `jwt-auth.guard.ts:23`
- [x] DB SSL doğrulaması kapalı (`rejectUnauthorized:false`). `services/api/src/database/ssl.ts`
- [ ] Mekan düzenleme sonrası yeniden moderasyon yok; her onboarded kullanıcı mekan oluşturabiliyor (spam riski).
- [x] Aynı kullanıcı aynı yorumu tekrar tekrar bildirebiliyor (unique kısıt yok).
- [x] Env doğrulama şeması yok (yalnızca DATABASE_URL kontrol ediliyor).
- [x] Yapılandırılmış log (pino JSON), istek logu ve Sentry (yalnızca 5xx/yakalanmamış, PII temizlenmiş) eklendi; DSN yokken kapalı. **Metrik hâlâ yok** (Prometheus/OTel metrikleri ayrı iş).
- [x] `x-request-id` doğrulanmadan yanıta yansıyordu — artık yalnızca `[A-Za-z0-9-_]{1,64}` kabul ediliyor, aksi halde yeni UUID üretiliyor; `x-request-id` yanıt header'ı, loglar ve Sentry tag'i aynı id'yi taşıyor.
- [x] Health derinliği: `GET /health/ready` DB + (varsa) Supabase auth health'i 2 sn timeout ile kontrol ediyor, bozuksa 503; `/health` (liveness) aynı kaldı.
- [ ] İki ayrı migration kaynağı (`services/api/.../migrations` ve `supabase/migrations`) — şema kayması riski, CI yalnızca API migration'larını up/down/up dener (`api-db` job'ı); `supabase/migrations` ve iki kaynak arası fark kontrolü yok.
- [ ] E-posta servisi yok (Resend planlanmıştı) — bildirim/moderasyon e-postaları gönderilemiyor.
- [ ] Push bildirimi (FCM) yok — MVP madde 8.
- [x] Mekan sahibi için onay/yayınlama akışı yok — `POST /admin/venues/:id/decision` (`publish`/`reject`→`draft`/`suspend`) ile kapatıldı. Not: `draft`'a çevrilen mekanı sahibinin yeniden onaya göndereceği bir uç henüz yok.

### Web
- [x] İngilizce yasal sayfalar yok (gizlilik/koşullar yalnızca TR). `/en/privacy` ve `/en/terms` eklendi (taslak; hukukçu gözden geçirmeli).
- [x] Analytics yok (PostHog/Mixpanel) — GO/NO-GO kararı için funnel ölçümü gerekiyor. PostHog (AB bölgesi) eklendi: yalnızca çerez onayı “Tümünü kabul et” ise, autocapture/replay kapalı, yalnızca açık olaylar (`src/lib/analytics.ts`). **Çalışması için `NEXT_PUBLIC_POSTHOG_KEY` gerekir** (yoksa tamamen kapalı); PostHog projesinde “Discard client IP data” açılmalı, saklama süresi 12 aya ayarlanmalı.
- [x] Hata izleme yok (yalnızca `console.error`). `@sentry/nextjs` eklendi (çerezsiz, PII'siz; onaydan bağımsız çalışır). **Çalışması için `NEXT_PUBLIC_SENTRY_DSN` gerekir** (yoksa SDK yüklenmez); kaynak haritası yüklemesi için `SENTRY_AUTH_TOKEN`/`SENTRY_ORG`/`SENTRY_PROJECT` opsiyonel; Sentry projesinde “Prevent Storing of IP Addresses” açılmalı. Backend (`services/api`) hata izlemesi ayrı.
- [x] `global-error.tsx` yok — root layout hataları için sayfa yok.
- [x] Görseller `unoptimized` — Next image optimizasyonu kapalı. `venue-card.tsx:47` ve 3 yerde daha (yorum formundaki blob: önizleme düz `<img>` kaldı).
- [x] Bekleme listesi formunda honeypot/captcha yok (yalnızca API rate limit). Honeypot + 2 sn minimum doldurma süresi eklendi; captcha yok.
- [x] Sitemap: build sırasında API düşükse yalnızca statik URL'ler kalıyor. Çalışan süreçte son başarılı API sonucu saklanıyor; API kapalıyken soğuk build hâlâ yalnızca statik URL üretir (ISR sonraki yenilemede düzeltir).
- [x] Geçici kod: eski API için `legacyAge` yeniden deneme mantığı kaldırılmalı. `apps/web/src/lib/data.ts:50-58`
- [ ] Erişilebilirlik: haritanın klavye alternatifi ve statik sayfalar WCAG AA için denetlenmedi.
- [ ] Mekan sayfalarına özel OG görseli yok.

### Testler
- [ ] Web: `sign-in-form`, `auth-callback`, `proxy.ts`, `account-view`, `venue-reviews`, `review-form`, `normalize`, `opening-hours`, `ratings`, `geo`, `seo`, `cookie-consent` testsiz.
- [ ] API: tüm controller'lar, `search.service`, `uploads.service`, `database.service` (advisory lock), `http-exception.filter` testsiz; Jest e2e yok (yalnızca manuel `scripts/e2e-auth-review.mjs`).
- [ ] Mobil: tek test dosyası var.

## 🟢 Düşük öncelik / sonraki fazlar
- [ ] Favoriler ve listeler, etkinlik takvimi (Phase 2)
- [ ] Mekan sahibi portalı arayüzü (Phase 3; API uçları hazır)
- [ ] Admin/moderasyon arayüzü (web) — API uçları yapıldıktan sonra
- [ ] Arama auto-complete, Meilisearch indexer
- [ ] Stripe / ödeme (Phase 3)
- [ ] OpenAPI/Swagger dokümantasyonu
- [ ] PWA manifest, apple-touch-icon
- [ ] Health check'in Redis/Meili'yi de kontrol etmesi
- [x] Kendi yorumunu "faydalı" işaretleme engeli
- [ ] Mobil: kullanılmayan bağımlılıklar (go_router, riverpod, supabase_flutter…), i18n, fiyat etiketi ham enum ("medium"), minSdk 28
- [ ] Web: Türkçe sayfada "London'da" yerine "Londra'da"
- [ ] Yasal metinlerin hukukçu tarafından gözden geçirilmesi (`[Şirket Unvanı]` alanları boş)

## Önerilen sıra
1. **Güvenlik kapanışları** (1 gün): pending mekan görünürlüğü, seed prod koruması, trust proxy, DEV_AUTH_BYPASS sertleştirme, web güvenlik başlıkları, yorum silmede foto temizliği.
2. **CI + Dockerfile** (1 gün): GitHub Actions'ta lint/test/build; API container'ı.
3. **Moderasyon ve purge** (2–3 gün): admin uçları (yorum/mekan/rapor onay-ret), zamanlanmış purge işi, fotoğraf moderasyon kuyruğu.
4. **Giriş tamamlama** (1–2 gün): şifre sıfırlama, Google/Apple (bulut Supabase projesi gerekir).
5. **Analytics + Sentry** (yarım gün) → yayına al ve bekleme listesi toplamaya başla.
6. **Mobil MVP** (2–3 hafta): harita, filtre, detay, giriş, yorum, push.
