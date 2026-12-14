# 01 — Mimari (Architecture)

> Satır numaraları 14 Aralık 2026, `ders-projesi` dalı (HEAD `dc58470` + çalışma
> ağacındaki arama değişikliği) içindir. Başka commit'ler satırları birkaç satır
> kaydırabilir; bulamazsan fonksiyon adını ara (`grep -n "applyListFilters"`).

## 1. Tek cümlede proje

KidSpot, ailelerin çocuk dostu mekanları (park, kafe, müze...) **harita ve filtrelerle bulduğu**,
**yorum ve fotoğraf paylaştığı**, yorumların **moderasyondan (moderation)** geçtiği bir web uygulamasıdır.
Telefon öncelikli (mobile-first) tasarlanmıştır ve ana ekrana kurulabilir (installable PWA).

## 2. Bileşenler ve aralarındaki konuşma

```mermaid
flowchart LR
    subgraph Client["Tarayıcı / PWA (telefon veya masaüstü)"]
        UI["React bileşenleri<br/>(client components)"]
    end

    subgraph Web["apps/web — Next.js 16 (port 3001)"]
        RSC["Server Components<br/>(SSR / ISR sayfalar)"]
        PROXY["proxy.ts<br/>(/hesap, /yonetim oturum kontrolü)"]
    end

    subgraph Api["services/api — NestJS 11 (port 3000, /api/v1)"]
        CTRL["Controller + Guard + ValidationPipe"]
        SVC["Service katmanı"]
        ORM["TypeORM 0.3<br/>(tek bağlantı havuzu)"]
    end

    DB[("PostgreSQL 16 + PostGIS<br/>uygulama veritabanı (5432)")]

    subgraph Supa["Supabase (yerelde Docker, 54321)"]
        AUTH["Auth (GoTrue)<br/>şifre hash'i burada"]
        STORE["Storage<br/>review-photos bucket"]
        SDB[("Supabase'in kendi Postgres'i<br/>auth.users (54322)")]
    end

    MAIL["Mailpit (yerel, 54324)<br/>Resend SMTP (canlı, planlı)"]
    TILES["OpenFreeMap<br/>harita karoları"]
    OBS["PostHog / Sentry<br/>(opsiyonel, env yoksa kapalı)"]

    UI -- "HTML isteği" --> RSC
    RSC -- "GET JSON (sunucudan sunucuya)" --> CTRL
    UI -- "fetch + Authorization: Bearer JWT<br/>(yazma işlemleri)" --> CTRL
    UI -- "kayıt / giriş / şifre" --> AUTH
    UI -- "PUT dosya (imzalı URL)" --> STORE
    UI -- "harita karoları" --> TILES
    UI -. "çerez onayı varsa" .-> OBS
    CTRL --> SVC --> ORM --> DB
    CTRL -- "JWKS ile JWT doğrulama" --> AUTH
    SVC -- "service role: imzalı upload URL,<br/>auth kullanıcısı / dosya silme" --> STORE
    SVC -- "service role" --> AUTH
    AUTH --> SDB
    AUTH -- "doğrulama ve şifre sıfırlama e-postası" --> MAIL
    PROXY -- "oturum çerezi yenileme" --> AUTH
```

### Parça parça

| Parça | Ne yapar | Neden seçildi |
|---|---|---|
| **Next.js 16 (App Router)** `apps/web` | Sayfaları sunucuda üretir (Server-Side Rendering, SSR) veya önceden üretip saatlik yeniler (Incremental Static Regeneration, ISR: `export const revalidate = 3600`, ör. `apps/web/src/app/(tr)/mekan/[slug]/page.tsx:4`). Etkileşimli parçalar (filtre, harita, formlar) tarayıcıda çalışan client component'lerdir. | SEO için sunucuda HTML (mekan sayfaları Google'da görünmeli), aynı kodla etkileşimli arayüz. Türkçe (`app/(tr)`) ve İngilizce (`app/en`) iki ayrı kök layout. |
| **NestJS 11** `services/api` | REST API. Her istek: Guard (kimlik) → Pipe (doğrulama) → Controller → Service → TypeORM → PostgreSQL. | Modüler yapı (her alan bir modül), dependency injection, `class-validator` ile DTO doğrulama, TypeORM ile hazır entegrasyon. |
| **PostgreSQL 16 + PostGIS** | Uygulama verisi: mekanlar, yorumlar, kullanıcı profilleri, şikayetler... Konum `geography(Point,4326)` sütunu. | "Bana 5 km içindeki mekanları en yakından sırala" PostGIS'in `ST_DWithin` / `ST_Distance` fonksiyonlarıyla tek SQL'de ve GIST indeksiyle hızlı yapılır. |
| **TypeORM 0.3** | Entity sınıfları ↔ tablolar, Repository ve QueryBuilder, transaction, kilit. | NestJS ile doğal entegrasyon, PostGIS ifadesini QueryBuilder içine yazmaya izin veriyor. Ayrıntı: `docs/ORM.md`. |
| **Supabase Auth (GoTrue)** | Kayıt, giriş, e-posta doğrulama, şifre sıfırlama, şifrenin **bcrypt** ile hash'lenmesi, JWT üretimi. | Şifre saklamayı kendimiz yazmamak (güvenlik açısından en riskli kod). Bizim API şifreyi hiç görmez. |
| **Supabase Storage** | Yorum fotoğrafları (`review-photos` bucket, 5 MB, JPEG/PNG/WebP). | Dosya API sunucusundan geçmez; tarayıcı doğrudan imzalı URL'ye yükler. |
| **Mailpit / Resend** | Yerelde tüm auth e-postaları Mailpit'e düşer (`supabase/config.toml:107-110`, arayüz `http://127.0.0.1:54324`). Canlıda Resend, Supabase'e SMTP olarak bağlanacak (`docs/DEPLOY.md:87`). | **Dürüst not:** Resend kodda yok; sadece dağıtım planında. Uygulamanın kendisi e-posta göndermez, hepsini GoTrue gönderir. |
| **PostHog / Sentry** (opsiyonel) | Analitik (yalnızca çerez bannerında "Tümünü kabul et" denirse) ve hata izleme. | Env değişkeni yoksa hiç yüklenmez (`apps/web/next.config.ts:23-28`, API: `services/api/src/main.ts:21`). |
| **MapLibre GL + OpenFreeMap** | Harita. Karolar `https://tiles.openfreemap.org` (`apps/web/src/components/venue-map.tsx:11`). | Ücretsiz, API anahtarı gerektirmez. |

### İki ayrı veritabanı var (sık karıştırılır)

1. **Uygulama veritabanı** (`infrastructure/docker-compose.yml`, port 5432): `venues`, `reviews`, `users`...
   Şeması `services/api/src/database/migrations/*.sql` dosyalarıyla kurulur.
2. **Supabase'in kendi Postgres'i** (port 54322): `auth.users` (e-posta + şifre hash'i) ve storage meta verisi.

`users.id` = Supabase `auth.users.id`. Yani profil bizde, kimlik bilgisi Supabase'te. Bağlantı noktası
JWT'deki `sub` alanıdır (`services/api/src/modules/auth/supabase-jwt.service.ts:107-111`).

## 3. Parçalar nasıl konuşur?

- **Protokol:** HTTP üzerinden REST + JSON. Tüm API yolları `/api/v1` ön ekli (`services/api/src/main.ts:37`).
- **Okuma (public):** Next.js sunucusu `GET /venues`, `GET /venues/:slug` gibi istekleri **sunucudan sunucuya**
  yapar (`apps/web/src/lib/api-client.ts:42-64`). Tarayıcı bu listeleri API'den değil Next.js'ten HTML olarak alır.
- **Yazma (giriş gerekli):** Tarayıcıdaki React kodu doğrudan API'ye `fetch` atar ve
  `Authorization: Bearer <access_token>` başlığını ekler (`apps/web/src/lib/account-api.ts:57-73`, satır 68).
  Token, Supabase tarayıcı istemcisinden alınır (`apps/web/src/lib/supabase/client.ts:20-25`).
- **Kimlik doğrulama:** API token'ı her istekte doğrular: imza (JWKS veya HS256), `aud = authenticated`,
  `iss = ${SUPABASE_URL}/auth/v1`, süre (`supabase-jwt.service.ts:40-77`). Token 1 saat geçerli
  (`supabase/config.toml:168`), Supabase istemcisi refresh token ile yeniler.
- **CORS:** API yalnızca `CORS_ORIGINS` listesindeki kaynaklara izin verir (`services/api/src/main.ts:51-58`).
- **Hata formatı:** `{ statusCode, message, error, code?, requestId }` (`services/api/src/common/filters/http-exception.filter.ts`).
  Web tarafı `code` alanına bakıp kullanıcıya doğru mesajı gösterir (`apps/web/src/lib/account-api.ts:36-47`).

## 4. Klasör haritası

```
kidspot/
├── apps/web/                         Next.js web uygulaması
│   ├── src/app/(tr)/                 Türkçe rotalar: /kesfet, /mekan/[slug], /kayit, /giris, /hesap, /yonetim
│   ├── src/app/en/                   İngilizce rotalar: /en/explore, /en/venue/[slug], /en/sign-up ...
│   ├── src/views/                    Sayfa gövdeleri (TR ve EN aynı view'u kullanır, locale parametresiyle)
│   ├── src/components/               UI bileşenleri (auth/, explore/, reviews/, admin/, account/)
│   ├── src/lib/                      API istemcisi, filtre ↔ URL dönüşümü, auth yardımcıları, SEO
│   ├── src/i18n/                     Sözlükler (tr.ts, en.ts) ve yerelleştirilmiş URL'ler (routes.ts)
│   ├── src/proxy.ts                  Next 16 "proxy" (eski adı middleware): hesap/admin sayfasına girişsiz gelen → giriş sayfası
│   └── next.config.ts                Güvenlik başlıkları (CSP, X-Frame-Options...), görsel ayarları
├── services/api/                     NestJS REST API
│   ├── src/main.ts                   Açılış: env doğrulama, helmet, ValidationPipe, CORS
│   ├── src/app.module.ts             Modüllerin listesi + global rate limit guard
│   ├── src/modules/                  venues, reviews, users, auth, admin, purge, search, uploads, waitlist, health
│   ├── src/database/entities/        12 TypeORM entity sınıfı (her tablo bir sınıf)
│   ├── src/database/migrations/      001–015 SQL migration'ları (+ her birinin .down.sql geri alma dosyası)
│   ├── src/database/seed.ts          Demo verisi (README'ye göre 43 mekan, 25 yorum) + giriş yapılabilen 2 yerel demo hesabı
│   ├── src/common/                   Ortak DTO, guard, pipe, exception filter, rate limit ayarları
│   └── scripts/                      Uçtan uca (e2e) scriptler: auth+yorum, moderasyon, eşzamanlılık yarışları, puan yarışı
├── packages/shared-types/            Web ve API'nin paylaştığı TypeScript tipleri (API sözleşmesi)
├── supabase/                         Yerel Supabase ayarı (config.toml), storage bucket migration'ı, e-posta şablonu
├── infrastructure/docker-compose.yml PostGIS (+ Redis, Meilisearch: başlıyor ama API henüz kullanmıyor)
├── apps/mobile/                      Flutter istemcisi — YARIM, yalnızca gelecek iş olarak anlat
└── docs/                             ORM.md, DEPLOY.md, AUTH-PROVIDERS.md, bu sunum klasörü
```

## 5. Veri modeli (ER diyagramı)

`docs/ORM.md:77-139` diyagramı kontrol edildi; migration'larla uyumlu. Aşağıda biraz genişletilmiş hali:

```mermaid
erDiagram
    USERS ||--o{ REVIEWS : "yazar (CASCADE)"
    USERS ||--o{ CONSENT_RECORDS : "rıza kaydı (CASCADE)"
    USERS ||--o{ REVIEW_HELPFUL : "oy verir (CASCADE)"
    USERS ||--o{ REVIEW_PHOTOS : "yükler (CASCADE)"
    USERS |o--o{ VENUES : "sahibi (SET NULL)"
    USERS |o--o{ REPORTS : "şikayet eden (SET NULL)"
    USERS |o--o{ MODERATION_ACTIONS : "admin (SET NULL)"
    VENUES ||--o{ REVIEWS : "CASCADE"
    VENUES ||--o{ VENUE_HOURS : "CASCADE"
    VENUES ||--o{ VENUE_PHOTOS : "CASCADE"
    REVIEWS ||--o{ REVIEW_PHOTOS : "CASCADE"
    REVIEWS ||--o{ REVIEW_HELPFUL : "CASCADE"
    REPORTS }o..o| REVIEWS : "target_type=review (FK yok)"
    REPORTS }o..o| REVIEW_PHOTOS : "target_type=photo (FK yok)"
    REPORTS }o..o| VENUES : "target_type=venue (FK yok)"
    DELETION_REQUESTS }o..o| USERS : "user_id (FK yok, denetim kaydı)"

    USERS {
        uuid id PK "= Supabase auth.users.id"
        citext email UK
        text role "parent | venue_owner | admin"
        smallint birth_year
        boolean age_verified
        timestamptz deleted_at "soft delete"
    }
    VENUES {
        uuid id PK
        varchar slug UK "trigger ile üretilir"
        geography location "PostGIS Point 4326"
        text timezone "açık mı hesabı için"
        tsvector search_vector "generated, tam metin arama"
        numeric average_rating "trigger ile güncellenir"
        int review_count
        text status "draft | pending | published | suspended"
        int version "optimistik kilit (015)"
    }
    VENUE_HOURS {
        uuid venue_id PK
        smallint day_of_week PK
        time opens_at
        time closes_at
    }
    REVIEWS {
        uuid id PK
        uuid venue_id FK
        uuid user_id FK
        smallint overall_rating "1-5 CHECK"
        text comment "20-4000 CHECK"
        int helpful_count
        text status "pending | published | rejected | removed"
    }
    REVIEW_PHOTOS {
        uuid id PK
        uuid review_id FK
        text url "UNIQUE(review_id, url)"
        text status "pending | approved | rejected"
    }
    REVIEW_HELPFUL {
        uuid review_id PK
        uuid user_id PK
    }
    REPORTS {
        uuid id PK
        text target_type
        uuid target_id
        text status "UNIQUE(reporter, target_type, target_id)"
    }
    DELETION_REQUESTS {
        uuid id PK
        uuid user_id
        timestamptz scheduled_for "+30 gün"
        timestamptz processed_at
        int attempts
    }
```

Önemli kısıtlar (constraint) ve nerede tanımlı oldukları:

| Kural | Nerede |
|---|---|
| Kullanıcı başına mekan başına **tek yorum** | `migrations/008_review_one_per_user.sql:9` (`reviews_venue_user_key`), entity: `entities/review.entity.ts:24` |
| Bir kullanıcı bir yoruma **tek "faydalı" oyu** | `migrations/004_reviews.sql:33` (bileşik PK) |
| Aynı hedefi **bir kez şikayet** | `migrations/010_report_unique.sql:21` |
| Puan 1–5, yorum 20–4000 karakter | `migrations/004_reviews.sql:7-11` + DTO'da tekrar |
| Ortalama puan ve yorum sayısı **trigger** ile | `migrations/004_reviews.sql:51-86` (`refresh_venue_rating`), eş zamanlı yazmalar için mekan satırı kilidi `migrations/014_venue_rating_lock.sql:19-36` |
| Mekan düzenlemede **optimistik kilit** (`version`) | `migrations/015_venue_version.sql:8`, entity `entities/venue.entity.ts:172` |
| Coğrafi indeks (GIST) | `migrations/003_venues.sql:48` |

**Neden ENUM değil `TEXT + CHECK`?** Yeni bir durum eklemek tek satırlık bir migration; PostgreSQL ENUM'unda
değer silmek/yeniden adlandırmak zahmetli. Entity'de `@Check(...)` ile aynen yansıtılır (`entities/review.entity.ts:29-35`).

**Şema kimin elinde?** Yalnızca SQL migration'larında. TypeORM tabloları değiştirmez:
`synchronize: false` (`services/api/src/database/data-source.ts:28`). `npm run db:check-entities --workspace @kidspot/api`
entity'ler ile gerçek şemanın birebir aynı olduğunu kontrol eder; CI bunu çalıştırır.
