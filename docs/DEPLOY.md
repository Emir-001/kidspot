# KidSpot yayına alma rehberi

Bu rehber, KidSpot'u (web + API + veritabanı + giriş/depolama) internete açmak için adım adım yol haritasıdır.
Teknik olmayan bir kurucu "Sizin yapacaklarınız" bölümlerini takip edebilir; "Geliştirici yapar" işaretli adımlar
geliştiriciye aittir. Her madde `[ ]` ile işaretlidir, bitirdikçe `[x]` yapın.

> **Panel adları değişebilir.** Sağlayıcıların (Vercel, Railway, Supabase, Resend, PostHog, Sentry, Cloudflare vb.)
> arayüz adları ve menü yerleri zamanla değişir. Buradaki yollar (ör. "Settings > API") Kasım 2026 itibarıyla
> bilinen adlara göredir; birebir bulamazsanız sağlayıcının arama kutusunu veya belgelerini kullanın.
> Emin olamadığım noktalar "**Doğrulayın**" ile işaretlidir.

> **Gizli değerleri asla sohbete, e-postaya veya mesajlaşma uygulamasına yapıştırmayın.**
> Service role key, veritabanı şifresi/bağlantı dizesi, Sentry auth token, SMTP/Resend API anahtarı, Apple `.p8`
> dosyası ve Google client secret gibi değerler **doğrudan ilgili sağlayıcının panelindeki ortam değişkeni (env)
> alanına** girilir. Geliştiriciye yalnızca gizli olmayan değerler verilir: URL'ler, proje adları/referansları,
> public (anon) anahtar. Tam liste: [6. Bana iletmeniz gerekenler](#6-geliştiriciye-iletilecekler-tablosu).

## İçindekiler

0. [Özet ve tahmini aylık maliyet](#0-özet-ve-tahmini-aylık-maliyet)
1. [Önerilen mimari](#1-önerilen-mimari)
2. [Sizin yapacaklarınız (hesap açma sırası)](#2-sizin-yapacaklarınız-hesap-açma-sırası)
3. [İlk yayın adımları (geliştirici yapar)](#3-ilk-yayın-adımları-geliştirici-yapar)
4. [Yayın sonrası](#4-yayın-sonrası)
5. [Yayından önce hukuki/ürün kontrolü (yayın engelleyici)](#5-yayından-önce-hukukiürün-kontrolü-yayın-engelleyici)
6. [Geliştiriciye iletilecekler tablosu](#6-geliştiriciye-iletilecekler-tablosu)
7. [İlgili belgeler](#7-ilgili-belgeler)

---

## 0. Özet ve tahmini aylık maliyet

Yayına almak için 8 hesap/servis gerekir: alan adı, Supabase, Railway, Vercel, Resend, PostHog, Sentry ve
(önerilir) bir uptime izleyici. Sıra önemlidir: önce hukuki kontrol (bölüm 5) ve alan adı, sonra Supabase,
Railway, Vercel, en son izleme araçları.

**Tahmini aylık maliyet (başlangıç ölçeği, günde birkaç yüz ziyaretçi):**

> **Kasım 2026 itibarıyla fiyatlar değişebilir; kesin tutarlar için her sağlayıcının fiyat sayfasına bakın.**
> Aşağıdakiler benim bildiğim yaklaşık aralıklardır, bu oturumda sağlayıcı sayfalarından doğrulanmadı.

| Kalem | Ücretsiz katman | Önerilen (ücretli) | Not |
|---|---|---|---|
| Alan adı | yok | ~10-25 USD/**yıl** | `.app` gibi uzantılar daha pahalı olabilir |
| Vercel (web) | Hobby: ücretsiz | Pro: ~20 USD/ay/kullanıcı | Hobby planı genelde **ticari olmayan** kullanım içindir; şirket sitesi için Pro gerekebilir. **Doğrulayın** |
| Railway (API + PostgreSQL) | küçük deneme kredisi | ~5-20 USD/ay (kullanıma göre) | Kullanıma göre faturalanır; API + küçük DB için genelde alt uç. Belirsiz |
| Supabase (Auth + Storage) | Free: 0 | Pro: ~25 USD/ay | Free projeler hareketsizlikte **duraklatılabilir** ve otomatik yedek garantisi zayıftır; canlı için Pro önerilir. **Doğrulayın** |
| Resend (e-posta) | ~3.000 e-posta/ay ücretsiz | ~20 USD/ay | Başlangıçta ücretsiz yeterli olabilir |
| PostHog EU (analitik) | ayda ~1 milyon olay ücretsiz | kullanıma göre | Başlangıçta ücretsiz |
| Sentry (hata) | Developer: ücretsiz | Team: ~26 USD/ay | Ücretsiz katmanda saklama süresi/özellikler sınırlı olabilir |
| UptimeRobot vb. | ücretsiz | ~7 USD/ay | Ücretsiz plan yeterli |

- **En düşük (hepsi ücretsiz/küçük):** yaklaşık **5-10 USD/ay** + alan adı. Riskleri: Vercel Hobby koşulları,
  Supabase Free duraklama/yedek, Sentry saklama süresi.
- **Önerilen canlı kurulum:** yaklaşık **50-80 USD/ay** (Vercel Pro + Supabase Pro + Railway) + alan adı.
- Trafik/kullanım arttıkça Railway, Supabase (depolama/bant genişliği), Resend ve PostHog kalemleri artar;
  bu yüzden bölüm 4'teki **maliyet alarmlarını** kurun.

---

## 1. Önerilen mimari

```
                  Ziyaretçi (tarayıcı)
                         |
        +----------------+-----------------+----------------------+
        |                |                 |                      |
        v                v                 v                      v
  kidspot.app      api.kidspot.app   <proje>.supabase.co     PostHog EU / Sentry EU
  Vercel           Railway (Docker)  Auth + Storage          (analitik yalnızca çerez
  Next.js web      NestJS API        (Frankfurt, AB)         onayıyla; hata raporu PII'siz)
        |                |                 ^   |
        |                |                 |   +--> Resend (SMTP) --> kullanıcı e-postası
        +--- NEXT_PUBLIC_API_URL --->      |
                         |      JWT doğrulama + service role
                         v      (foto yükleme, hesap silme)
                  Railway PostgreSQL + PostGIS
                  (UYGULAMA veritabanı: mekanlar, yorumlar, kullanıcı profilleri)
```

| Katman | Seçim | Neden / not |
|---|---|---|
| Web | **Vercel** | Next.js 16 için doğal ev sahibi |
| API | **Railway** (alternatif: **Fly.io**) | `services/api/Dockerfile` ile Docker imajı; Fly.io da aynı imajı çalıştırır |
| Uygulama veritabanı | **Railway PostgreSQL + PostGIS** | Aşağıya bakın |
| Auth + Storage | **Supabase bulut, AB bölgesi (ör. Frankfurt)** | KVKK/GDPR: veri AB'de kalır |
| E-posta | **Resend** (Supabase'e SMTP olarak) | Supabase'in yerleşik e-postası canlı için uygun değildir (AUTH-PROVIDERS.md §8) |
| Analitik | **PostHog EU** | Yalnızca çerez bannerında "Tümünü kabul et" sonrası yüklenir |
| Hata izleme | **Sentry, EU veri bölgesi** | PII temizlenmiş; çerezsiz |

### Önemli: iki ayrı veritabanı vardır

Mevcut kod, **uygulama verisi için `DATABASE_URL` ile bağlanılan ayrı bir PostgreSQL** varsayar
(`services/api/src/database/migrations`, 001'den itibaren). **Supabase'in kendi Postgres'i ise yalnızca Auth ve
Storage içindir** (`supabase/migrations` altında yalnızca `review-photos` bucket'ı vardır). `users.id`, Supabase
`auth.users.id` değerini yansıtır ama aralarında veritabanı düzeyinde bağlantı (FK) yoktur; API ikisini JWT ve
service role ile birleştirir.

Uygulama veritabanını nereye koyacaksınız?

| | **A) Railway PostgreSQL + PostGIS** (önerilen) | **B) Supabase'in kendi Postgres'i** |
|---|---|---|
| Artı | API ile aynı yerde, özel ağ (düşük gecikme, ek bağlantı kuralı yok); Auth/Storage'dan bağımsız (biri bozulursa diğeri etkilenmez) | Tek sağlayıcı, tek fatura; Pro planda günlük yedek paneli; PostGIS eklentisi panelden açılır |
| Eksi | **PostGIS desteği doğrulanmalı** (aşağıda); yedekleme ayarı sizde; ayrı DB hizmeti = ayrı fatura | Auth ve uygulama aynı veritabanında karışır; bağlantı için **Session pooler** gerekir (IPv4; transaction pooler purge'ün advisory lock'unu bozabilir); Railway→Supabase bağlantısı internet üzerinden (SSL şart); Supabase Free'de duraklama riski |
| Kod değişikliği | yok | yok (yalnızca `DATABASE_URL`, `DATABASE_SSL=true`) |

**Doğrulanması gereken nokta (PostGIS):** migration 001 şu eklentileri kurar: `postgis`, `pgcrypto`, `citext`,
`pg_trgm`. Railway'in varsayılan PostgreSQL şablonunda PostGIS bulunmayabilir; Railway'de PostGIS'li bir şablon/imaj
(ör. `postgis/postgis`) kullanmanız gerekebilir. **Geliştirici, Railway'de DB'yi kurduktan sonra
`SELECT postgis_version();` ile doğrulamalıdır.** PostGIS yoksa seçenek B'ye (Supabase) geçilir. Bu rehberdeki
Railway veritabanı adımları A seçeneğine göredir; B için `DATABASE_URL` yerine Supabase "Connect" ekranındaki
**Session pooler** dizesini kullanın (gizli: panele girin).

> Güncel durum notu: kod Redis ve Meilisearch'i **kullanmaz** (README: "containers start, the API does not use them
> yet"). `REDIS_URL` ve `MEILI_*` canlıda gerekmez; bu servisleri açmayın.
> Hız sınırlama şimdilik **bellek içidir**: API'yi **tek kopya (replica)** çalıştırın.

---

## 2. Sizin yapacaklarınız (hesap açma sırası)

Önerilen sıra: alan adı → Supabase → Railway → Vercel → Resend → PostHog → Sentry → uptime izleyici.
Not: Resend'in alan adı doğrulaması ve Supabase SMTP ayarı alan adı hazır olmadan yapılamaz.

### 2.1 Alan adı (örnek: `kidspot.app`)

- [ ] Bir alan adı kayıt firmasından (Cloudflare Registrar, Namecheap, GoDaddy vb.) alan adını satın alın.
- [ ] Alan adı yönetim panelinde **DNS kayıtlarına** girebileceğiniz sayfayı bulun. Kayıtların tam değerlerini
      ilgili sağlayıcı size gösterir; aşağıdakiler yalnızca **hangi kayıtların gerektiğini** özetler:

| Ne için | Kayıt | Nereden alacaksınız |
|---|---|---|
| Web (kök alan adı) | `A` veya `ALIAS/CNAME` kaydı | Vercel > Project > Settings > Domains ekranı değerleri gösterir |
| Web (`www`) | `CNAME` | Aynı ekran |
| API (`api.kidspot.app`) | `CNAME` (Fly.io'da `A`/`AAAA`) | Railway > API servisi > Settings > Networking > Custom Domain |
| E-posta (Resend) | `SPF` (TXT), `DKIM` (TXT/CNAME), önerilen `DMARC` (TXT: `_dmarc`) | Resend > Domains ekranı değerleri gösterir |

- [ ] Kayıtları sağlayıcıların gösterdiği değerlerle **birebir** ekleyin; yayılması dakikalar-saatler sürebilir.
- [ ] DMARC için başlangıç önerisi: `v=DMARC1; p=none; rua=mailto:<sizin-adresiniz>`. Gönderim sorunsuz çalışınca
      `quarantine`'e yükseltmeyi geliştiriciyle konuşun.

> Çok fazla alt alan adı kullanmayın: `kidspot.app` (web) ve `api.kidspot.app` (API) yeterlidir. Web ve API'nin aynı
> "site" altında olması çerez/CORS işlerini kolaylaştırır.

### 2.2 Supabase (Auth + Storage)

- [ ] https://supabase.com/dashboard adresinde hesap açın, **yeni proje** oluşturun.
      **Region: Frankfurt (eu-central-1)** veya başka bir AB bölgesi. Bölge sonradan değiştirilemez.
- [ ] Veritabanı şifresi oluşturun ve parola yöneticisine kaydedin (**gizli; kimseye iletmeyin**).
- [ ] Önerilen: canlı için **Pro** plana geçin (bölüm 0 uyarısı).
- [ ] **Authentication > URL Configuration** (panel adı değişebilir):
  - **Site URL:** `https://kidspot.app`
  - **Redirect URLs** (uygulamadaki gerçek rotalar `apps/web/src/app` altında doğrulandı: TR `/auth/callback`,
    EN `/en/auth/callback`; şifre sıfırlama dönüşü bu callback'e `?next=/sifre-yenile` veya
    `?next=/en/reset-password` ekleyerek gelir):
    - `https://kidspot.app/**` (önerilen: `?next=` gibi sorgu parametrelerini de kapsar)
    - Dar liste tercih ederseniz en az: `https://kidspot.app/auth/callback` ve
      `https://kidspot.app/en/auth/callback`. Sorgu parametreli adreslerde eşleşme sorunu olursa joker (`/**`)
      biçimine geçin. **Doğrulayın:** şifre sıfırlama e-postasındaki bağlantıyla deneyin.
    - `www` kullanıyorsanız `https://www.kidspot.app/**` de ekleyin.
- [ ] **Authentication > Sign In / Providers > Email:** **Confirm email** (e-posta onayı) **açık** olsun.
      Sosyal giriş (Google/Apple) kurulumu isteğe bağlıdır: [AUTH-PROVIDERS.md](AUTH-PROVIDERS.md) §3-5.
- [ ] **E-posta onayı ve şifre kuralları panelde de `supabase/config.toml` ile aynı olmalı** (bulut proje bu
      dosyayı kendiliğinden okumaz):
  - **Authentication > Sign In / Providers > Email:** **Confirm email** açık; **Email OTP Expiration**
    (onay/sıfırlama bağlantısı ve kodunun geçerlilik süresi) **86400** saniye (24 saat, Supabase'in üst sınırı).
  - Aynı sayfada (veya **Authentication > Policies / Password Security**): **Minimum password length** = **8**,
    **Password requirements** = **küçük harf + büyük harf + rakam** ("Lowercase, uppercase letters and digits").
  - Neden: ders gereksinimi (onay bağlantısı 24 saatte geçersiz olmalı, düzgün şifre yönetimi) ve güvenlik
    (zayıf şifreler Supabase tarafında `422 weak_password` ile reddedilir; arayüz kontrolü atlanabilse bile).
    **Doğrulayın:** `Ab1` veya `abcdefgh` ile kayıt reddedilmeli, `Guclu-Sifre1` gibi bir şifreyle kabul edilmeli.
- [ ] **E-posta (SMTP):** önce 2.5'te Resend'i kurun, sonra **Authentication > Emails > SMTP Settings** alanına
      Resend'in verdiği SMTP bilgilerini girin (host, port, kullanıcı, şifre = Resend API anahtarı,
      gönderen `no-reply@kidspot.app`). SMTP şifresi **gizlidir**: yalnızca Supabase paneline girin.
      Sonra **Authentication > Rate Limits** altında saatlik e-posta limitini beklenen trafiğe göre yükseltin.
- [ ] **E-posta şablonları:** Supabase bulutu `supabase/config.toml` içindeki şablon ayarını kendiliğinden
      okumaz; **panelden elle** girilir (AUTH-PROVIDERS.md §8):
      **Authentication > Emails > Templates > Reset Password** → konu: `KidSpot şifre sıfırlama / password reset`,
      içerik: `supabase/templates/recovery.html` dosyasının tamamı. "Confirm signup" ve "Magic Link"
      şablonlarını da (isteğe bağlı) Türkçe/İngilizce güncelleyin. Yalnızca `recovery.html` repoda hazırdır.
      (Alternatif: geliştirici `supabase config push` ile yükleyebilir; **Doğrulayın**.)
- [ ] **`review-photos` bucket'ı:** geliştirici yapar (bölüm 3.1): `supabase link` + `supabase db push`.
      Bu komut **yalnızca** `supabase/migrations` içindir (bucket). Uygulama veritabanı migration'ları ayrıdır
      (bölüm 3.2).
- [ ] **JWT / issuer:** yeni projelerde JWT imzalama anahtarları asimetriktir (ES256/RS256 gibi); API token'ı
      `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` adresinden doğrular, ek bir ayar gerekmez ve
      `SUPABASE_JWT_SECRET` **boş bırakılır**. Yalnızca eski HS256 "Legacy JWT secret" kullanan bir proje
      için doldurulur (Project Settings > JWT Keys). `SUPABASE_JWT_AUD` varsayılanı `authenticated`'dır, değiştirmeyin.
- [ ] **Anahtarlar** (Project Settings > API):

| Değer | Gizli mi? | Nereye |
|---|---|---|
| Project URL (`https://<ref>.supabase.co`) | Hayır | Geliştiriciye iletin; Vercel `NEXT_PUBLIC_SUPABASE_URL` ve Railway `SUPABASE_URL` |
| `anon` (veya "publishable") key | Hayır (tarayıcıya gömülür) | Geliştiriciye iletebilirsiniz; Vercel `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| `service_role` key | **EVET, çok gizli** | **Yalnızca** Railway API servisinin `SUPABASE_SERVICE_ROLE_KEY` alanına. Asla iletmeyin, Vercel'e koymayın |
| Veritabanı şifresi | **EVET** | Yalnızca parola yöneticisi (seçenek B'de Railway `DATABASE_URL`) |

- [ ] Proje referansını (`<ref>`, panel adresindeki kısa kod) geliştiriciye iletin (gizli değil).

### 2.3 Railway (API + PostgreSQL) — alternatif: Fly.io

- [ ] https://railway.com adresinde hesap açın (GitHub ile giriş kolaydır), ödeme yöntemi ekleyin.
- [ ] Yeni proje oluşturun. **Bölge:** AB (Railway panelinde Amsterdam gibi bir AB bölgesi; **Doğrulayın**,
      seçenekler değişebilir).
- [ ] **PostgreSQL + PostGIS:** projeye bir PostgreSQL ekleyin. **PostGIS desteği doğrulanmalıdır** (bölüm 1):
      varsayılan şablon PostGIS içermiyorsa PostGIS'li bir şablon/imaj seçin. Geliştirici
      `SELECT postgis_version();` ile kontrol eder; olmuyorsa Supabase Postgres'e (seçenek B) dönülür.
- [ ] **API servisi:** "New > GitHub Repo" ile bu depoyu bağlayın (veya geliştirici bağlar), sonra servis ayarlarında
      (panel adları değişebilir):
  - **Build:** Dockerfile kullanılacak. **Dockerfile yolu:** `services/api/Dockerfile`
  - **Build context = depo kökü** (Dockerfile içindeki `COPY package.json ...` komutları kökten çalışır; ayar
    ekranında "Root Directory" boş/`/` kalmalı). Railway'in Dockerfile yolunu ayarlama biçimi
    (ör. `RAILWAY_DOCKERFILE_PATH=services/api/Dockerfile` değişkeni veya `railway.json`) için **Doğrulayın**.
  - **Port:** imaj `PORT=3000` ile açılır; Railway'in verdiği `PORT` varsa kod onu kullanır.
  - **Kopya sayısı: 1** (hız sınırlama bellek içidir).
- [ ] **Sağlık kontrolü (Settings > Healthcheck path):** `/api/v1/health`
      (liveness: süreç ayakta mı + veritabanına `SELECT 1`). Uptime izleyici için ayrıca
      `/api/v1/health/ready` (readiness: veritabanı + Supabase Auth; biri bozuksa `503`) kullanılır.
- [ ] **Ortam değişkenleri** — Railway servisinin **Variables** ekranına girin (gizlileri siz girin):

| Değişken | Değer | Zorunlu mu? | Gizli mi? |
|---|---|---|---|
| `NODE_ENV` | `production` (imaj zaten ayarlar) | imajda var | Hayır |
| `PORT` | `3000` (imaj ayarlar; Railway kendi `PORT`'unu verirse dokunmayın) | - | Hayır |
| `DATABASE_URL` | Railway PostgreSQL'in **özel (private/internal)** bağlantı dizesi (referans değişkeni `${{Postgres.DATABASE_URL}}` biçimi; **Doğrulayın**) | **EVET** (her ortamda) | **EVET** |
| `DATABASE_SSL` | Railway özel ağında genelde `false`; **herkese açık** adres veya Supabase DB için `true` | önerilir | Hayır |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | `true` (sertifika doğrulaması). Yalnızca kendinden imzalı sertifikada `false` ve gerekçeyle | hayır | Hayır |
| `DATABASE_SSL_CA` | Özel CA gerekiyorsa PEM metni (satır sonları `\n`); aksi halde boş | hayır | Hayır |
| `DATABASE_POOL_MAX` | `10` (varsayılan) | hayır | Hayır |
| `SUPABASE_URL` | `https://<ref>.supabase.co` | **EVET (production'da zorunlu)** | Hayır |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key | **EVET (production'da zorunlu)** | **EVET** |
| `SUPABASE_JWT_SECRET` | **Boş bırakın** (yeni projeler); yalnızca HS256 legacy projede doldurun | hayır | **EVET** (doldurulursa) |
| `SUPABASE_JWT_AUD` | `authenticated` (varsayılan) | hayır | Hayır |
| `DEV_AUTH_BYPASS` | **Tanımlamayın veya `false`.** `true` olursa production'da API **açılmaz** (başlangıç hatası). Asla `true` yapmayın | - | Hayır |
| `CORS_ORIGINS` | Virgülle ayrılmış izinli web adresleri: `https://kidspot.app,https://www.kidspot.app` (localhost eklemeyin) | **EVET** (yoksa tarayıcı istekleri engellenir/yanlış açılır; `.env.example` varsayılanı localhost'tur) | Hayır |
| `TRUST_PROXY` | `1` (Railway önünde 1 proxy adımı var; **Doğrulayın**: değer proxy sayısıyla eşleşmeli). Yanlış değer hız sınırını bozar / IP sahteciliğine açar | **EVET** | Hayır |
| `RATE_LIMIT_WINDOW_SECONDS` | `60` (varsayılan) | hayır | Hayır |
| `RATE_LIMIT_MAX_REQUESTS` | `120` (varsayılan; IP ve rota başına) | hayır | Hayır |
| `RATE_LIMIT_SKIP_IPS` | Boş bırakın: Vercel çıkış IP'leri sabit değildir, bu yüzden Vercel'de işe yaramaz (yerine `INTERNAL_API_KEY` kullanın) | hayır | Hayır |
| `INTERNAL_API_KEY` | En az 32 karakterlik rastgele değer; kendiniz üretin (ör. `openssl rand -hex 32`). **Vercel'deki `INTERNAL_API_KEY` ile birebir aynı olmalı.** Bu değeri `x-internal-api-key` başlığında gönderen istekler (web'in sunucu tarafı istekleri) IP başına hız sınırına takılmaz. Boş veya 32 karakterden kısaysa bu muafiyet tamamen kapalıdır | **önerilir** (yoksa site kendi trafiğiyle 429 alabilir) | **EVET** |
| `PURGE_JOB_ENABLED` | `true` (production'da zaten varsayılan açık; açıkça yazmak iyi olur). Günlük 03:30 kalıcı silme işi | önerilir | Hayır |
| `LOG_LEVEL` | `info` | hayır | Hayır |
| `SENTRY_DSN` | Sentry **API** projesinin DSN'i (boşsa Sentry kapalı) | önerilir | Gizli değil ama gereksiz paylaşmayın |
| `SENTRY_ENVIRONMENT` | `production` | hayır | Hayır |
| `SENTRY_TRACES_SAMPLE_RATE` | `0` (yalnızca hatalar) | hayır | Hayır |
| `SEED_DEMO_USERS` | **Tanımlamayın**; canlıda seed çalıştırılmaz (bölüm 3.3) | - | - |

  `REDIS_URL`, `MEILI_URL`, `MEILI_MASTER_KEY`, `MEILI_INDEX` `.env.example`'da vardır ama kod bunları kullanmaz;
  canlıya girmeyin.

- [ ] **Özel alan adı:** servis > Settings > Networking > **Custom Domain** → `api.kidspot.app`; Railway'in
      gösterdiği `CNAME` değerini DNS'e ekleyin (bölüm 2.1).
- [ ] **Fly.io alternatifi:** aynı imaj (`fly launch --dockerfile services/api/Dockerfile`, build context kök) ve
      aynı değişkenler (`fly secrets set` ile gizliler). Postgres için Fly'ın yönetilen DB'si PostGIS desteği ve
      fiyatı açısından ayrıca doğrulanmalıdır. Bu rehberin adımları Railway içindir.
- [ ] **Yedekleme:** Railway DB için yedek ayarını açın (bölüm 4.1).

### 2.4 Vercel (web)

- [ ] https://vercel.com adresinde hesap açın (GitHub ile), depoyu **Import** edin.
- [ ] **Monorepo ayarları** (Project Settings > General / Build & Development Settings; panel adları değişebilir).
      CI'daki sıra esas alındı (`.github/workflows/ci.yml`, `web` işi: `npm ci` → shared-types build → web build):
  - **Framework Preset:** Next.js
  - **Root Directory:** `apps/web` ve **"Include source files outside of the Root Directory in the Build Step"**
    seçeneği **açık** (monorepo paylaşımlı paketleri `packages/shared-types` kök dışındadır).
  - **Install Command:** `cd ../.. && npm ci`
  - **Build Command:** `cd ../.. && npm run build --workspace @kidspot/shared-types && npm run build --workspace @kidspot/web`
  - **Node.js sürümü:** 22.x (CI ile aynı).
  - Bu komutlar CI'ın yaptığıyla aynı sıradadır (önce `shared-types`, sonra web) ama Vercel üzerinde bu depoyla
    **henüz denenmedi**; ilk dağıtımda hata alınırsa geliştirici düzeltir. **Doğrulayın.**
- [ ] **Ortam değişkenleri** (Settings > Environment Variables; "Production" ortamı):

| Değişken | Değer | Zorunlu mu? | Gizli mi? |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://kidspot.app` (canonical, sitemap, Open Graph) | **EVET** | Hayır |
| `NEXT_PUBLIC_API_URL` | `https://api.kidspot.app/api/v1` | **EVET** (yoksa varsayılan `localhost:3000`'dir; API'ye ulaşılamazsa site **örnek verilere** düşer) | Hayır |
| `INTERNAL_API_KEY` | Railway'deki `INTERNAL_API_KEY` ile **birebir aynı** değer (≥32 karakter, ör. `openssl rand -hex 32`). **Asla `NEXT_PUBLIC_` önekiyle eklemeyin** (tarayıcıya sızar); yalnızca sunucu tarafında kullanılır. Vercel'de "Sensitive" işaretleyin | **önerilir** | **EVET** |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` | **EVET** (boşsa giriş/kayıt "yakında" gösterir; CSP ve foto alan adı da buradan türer) | Hayır |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon/publishable key | **EVET** | Hayır (public) |
| `NEXT_PUBLIC_AUTH_PROVIDERS` | boş (yalnızca e-posta/şifre) veya Supabase'te açtığınız sağlayıcılar: `google`, `apple` / `google,apple` | hayır | Hayır |
| `NEXT_PUBLIC_POSTHOG_KEY` | PostHog proje anahtarı (`phc_...`; boşsa analitik tamamen kapalı) | hayır | Hayır (tarayıcıya gömülür) |
| `NEXT_PUBLIC_POSTHOG_HOST` | `https://eu.i.posthog.com` (boşsa bu varsayılan) | hayır | Hayır |
| `NEXT_PUBLIC_ANALYTICS_HASH_SALT` | Rastgele uzun bir metin; giriş yapmış kullanıcı kimliğinin PostHog'a gitmeden önce SHA-256 ile karıştırılması için. Boşsa giriş yapanlar da anonim kalır | hayır | Tarayıcıya gömülür: gizli sayılmaz (takma adlandırma sağlar) |
| `NEXT_PUBLIC_SENTRY_DSN` | Sentry **web** projesinin DSN'i (boşsa SDK yüklenmez) | önerilir | Hayır |
| `SENTRY_ENVIRONMENT` | `production` | hayır | Hayır |
| `NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE` | `0.1` (varsayılan); maliyeti azaltmak için `0` | hayır | Hayır |
| `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT` | Kaynak harita (source map) yükleme; **üçü birlikte** verilmezse yükleme hiç yapılmaz, build yine geçer | **opsiyonel** | `SENTRY_AUTH_TOKEN` **EVET** (Vercel'de "Sensitive" işaretleyin, iletmeyin) |

- [ ] **Çok önemli:** `NEXT_PUBLIC_*` değerleri **derleme sırasında koda gömülür**. Bu değerlerden biri değişirse
      (ya da sonradan eklenirse) Vercel'de **yeniden dağıtım (Redeploy)** yapmanız gerekir; yalnızca değişkeni
      kaydetmek canlı siteyi güncellemez. Content-Security-Policy de aynı değerlerden üretilir
      (`apps/web/next.config.ts`): yanlış adres, tarayıcı konsolunda CSP hatası verir.
- [ ] **Sıra:** önce API'nin canlı ve sağlıklı olduğunu doğrulayın (`https://api.kidspot.app/api/v1/health`),
      sonra web'i dağıtın. Aksi halde web, derleme sırasında API'ye ulaşamayıp **örnek (demo) veriyi** sayfalara
      gömebilir.
- [ ] **Domains** bölümünde `kidspot.app` (ve `www`) ekleyin; DNS kayıtları bölüm 2.1'dedir.
- [ ] Hız sınırı notu: Vercel'in sunucu tarafı istekleri değişken IP'lerden gelir ve API'de IP başına
      sınır uygulanır; çıkış IP'leri sabit olmadığından `RATE_LIMIT_SKIP_IPS` burada işe yaramaz. Bunun yerine
      `INTERNAL_API_KEY`'i **Railway ve Vercel'de aynı değerle** tanımlayın; web bu anahtarı sunucu tarafı
      isteklerinde gönderir ve API bu istekleri sınırlamaz. Değeri değiştirirseniz ikisini birlikte güncelleyip
      ikisini de yeniden dağıtın.

### 2.5 Resend (e-posta)

- [ ] https://resend.com hesabı açın; **Domains > Add Domain** → `kidspot.app` (**EU bölgesini** seçebiliyorsanız seçin;
      **Doğrulayın**, seçenek plana göre değişebilir).
- [ ] Resend'in gösterdiği **SPF, DKIM** (ve önerilen DMARC) kayıtlarını DNS'e ekleyin (bölüm 2.1); durum "Verified"
      olunca devam edin.
- [ ] **API Keys:** yalnızca gönderim yetkisi olan bir anahtar oluşturun. Bu anahtar Supabase SMTP şifresi olarak
      kullanılır. **Gizli: yalnızca Supabase paneline girin.** (Resend SMTP ayrıntıları, host/port/kullanıcı adı,
      Resend belgelerinde yazar: **Doğrulayın**.)

### 2.6 PostHog EU (analitik)

- [ ] https://eu.posthog.com adresinde hesap açın (EU bölgesi: hesap ilk açılırken seçilir).
- [ ] Yeni proje oluşturun; **Project API key** (`phc_...`) → Vercel `NEXT_PUBLIC_POSTHOG_KEY`;
      host `https://eu.i.posthog.com`.
- [ ] **IP saklamayı kapatın (zorunlu; gizlilik metniyle tutarlılık):** Project settings içinde
      **"Discard client IP data"** seçeneğini **açın** (panel yolu değişebilir; "IP data" araması yapın).
- [ ] **Saklama süresi:** gizlilik metni analitik olayları için en fazla **12 ay** der. Project settings >
      veri saklama (data retention) ayarını 12 ay veya daha kısa yapın. Bu ayar bazı planlarda ücretli
      olabilir; **Doğrulayın**. Ayarlanamıyorsa ya plan yükseltilir ya da gizlilik metni güncellenir.
- [ ] Oturum kaydı (session replay) **kapalı** kalsın (kod zaten kapatır; panelde de açmayın).
- [ ] Uygulama, analitiği yalnızca kullanıcı çerez bannerında "Tümünü kabul et" derse yükler.

### 2.7 Sentry (hata izleme, EU)

- [ ] https://sentry.io adresinde hesap açarken **veri bölgesi: EU (Frankfurt)** seçin. Bölge sonradan
      değiştirilemez; yanlış seçerseniz yeni organizasyon açılır.
- [ ] **İki proje** oluşturun: biri API (platform Node.js/NestJS), biri web (Next.js). Her birinin **DSN**'i vardır
      (API → Railway `SENTRY_DSN`, web → Vercel `NEXT_PUBLIC_SENTRY_DSN`). DSN'ler gizli değildir ama
      gereksiz paylaşmayın.
- [ ] **IP saklamayı kapatın (zorunlu):** her proje için **Settings > Security & Privacy >
      "Prevent Storing of IP Addresses"** (organizasyon düzeyinde de bulunabilir) **açık** olsun.
- [ ] **Saklama süresi:** gizlilik metni hata raporları için en fazla **90 gün** der. Sentry'nin olay saklama süresi
      plana göre sabittir (çoğu planda 90 gün); **Doğrulayın**. 90 günden uzunsa metin ya da plan değişmelidir.
- [ ] **Uyarılar:** Alerts > yeni hata ve hata artışı için e-posta uyarısı açın (bölüm 4.2).
- [ ] İsteğe bağlı kaynak haritası: Sentry'de **Organization auth token** oluşturup **doğrudan Vercel'e**
      `SENTRY_AUTH_TOKEN` olarak girin (+ `SENTRY_ORG`, `SENTRY_PROJECT` slug değerleri). Token'ı iletmeyin.

### 2.8 Uptime izleyici (UptimeRobot veya benzeri)

- [ ] Ücretsiz hesap açın; HTTP(S) monitörü ekleyin: `https://api.kidspot.app/api/v1/health/ready`
      (5 dakikada bir). Bildirim e-postanızı girin. Ayrıca `https://kidspot.app` için ikinci bir monitör.

---

## 3. İlk yayın adımları (geliştirici yapar)

Bu bölüm geliştirici içindir. Gizli değerler geliştiricinin bilgisayarında **bulunmak zorunda değildir**; komutlar
mümkün olduğunca Railway/Supabase içinden çalıştırılır.

### 3.1 Supabase `review-photos` bucket'ı

- [ ] Depo kökünde: `npx supabase login`, sonra `npx supabase link --project-ref <ref>`
      (veritabanı şifresi istenebilir: kurucu yerine kendisi girer, sohbete yazılmaz), ardından
      `npx supabase db push`.
- [ ] Doğrula: Supabase panelinde Storage > `review-photos` bucket'ı var (public, 5 MB, jpeg/png/webp).
- [ ] Not: `supabase db push` yalnızca `supabase/migrations` içindir. Geri alma:
      `supabase/rollbacks/20261112000000_review_photos_bucket.down.sql` (bucket'ı önce boşaltın).

### 3.2 Uygulama veritabanı migration'ı (ayrı sistem)

- [ ] Önce PostGIS'i doğrulayın: DB'ye bir sorgu ekranından `SELECT postgis_version();`
      (migration 001 `postgis`, `pgcrypto`, `citext`, `pg_trgm` kurar).
- [ ] Migration'ı **Docker imajıyla** çalıştırın (README "Deploy" ile aynı komut):
      `node dist/database/run-migrations.js up`.
      Üç yol (kolaylığa göre):
  - Railway servisinde **Pre-deploy Command** olarak `node dist/database/run-migrations.js up` (her yayından önce,
    yeni sürüm başlamadan çalışır; idempotent). **Doğrulayın:** özellik adı/yeri.
  - Railway CLI ile servis ortamında tek seferlik komut/kabuk (`railway ssh` vb.; **Doğrulayın**).
  - Yerelde, depodan imaj kurup: `docker build -f services/api/Dockerfile -t kidspot-api .` ve
    `docker run --rm --env-file <gizli-env-dosyası> kidspot-api node dist/database/run-migrations.js up`
    (DB'ye **herkese açık** adres gerekir; env dosyasını depoya koymayın).
- [ ] Doğrula: `schema_migrations` tablosunda tüm migration'lar listeli; çalışma çıktısında hata yok.
- [ ] Geri alma: `... run-migrations.js down` her çağrıda **bir** migration geri alır (veri kaybı riski olabilir;
      canlıda önce yedek alın).

### 3.3 Seed canlıda ÇALIŞTIRILMAZ

- [ ] `npm run db:seed` **canlı veritabanına çalıştırılmaz**: 43 demo mekan, demo kullanıcı ve yorumlar gerçek
      veriyi kirletir. Kod da `NODE_ENV=production` veya yerel olmayan `DATABASE_URL` için `--allow-remote`
      olmadan reddeder; **bu bayrağı canlıda kullanmayın**. Seed, Docker imajında da yoktur.
- [ ] **Gerçek mekan verisi nasıl girilecek (şimdilik):** hazır bir içe aktarma aracı yoktur. Geçici yollar:
      mekan sahibi hesabıyla API üzerinden mekan oluşturma + `/yonetim` panelinde onay (`pending` → `published`,
      admin kararı), ya da geliştiricinin SQL ile kontrollü ekleme. Toplu veri girişi için bir içe aktarma betiği
      ayrı bir iştir (EKSIKLER.md ile birlikte planlanmalı).
- [ ] Başlangıçta site boş görünürse bu beklenen bir durumdur; ilk mekanlar eklenmeden duyuru yapmayın.

### 3.4 İlk admin

- [ ] Kurucu, sitede normal kayıt olur (e-posta onayı + onboarding formu: doğum yılı ve onaylar, 18+). Onboarding
      tamamlanmadan admin yapılamaz (`not_onboarded`).
- [ ] Geliştirici yetkiyi verir. İki yol:
  - **A (önerilen, imajda ts-node olmadığı için):** depo yerelde, `DATABASE_URL` canlı DB'nin **herkese açık**
    adresiyle (gizli, yalnızca geliştiricinin kabuğunda): `NODE_ENV=production` olduğundan
    `npm run admin:grant --workspace @kidspot/api -- <e-posta> --allow-remote`
    (`DATABASE_SSL=true` gerekebilir). Komut `moderation_actions` tablosuna denetim kaydı da yazar.
  - **B:** DB sorgu ekranında `UPDATE users SET role = 'admin' WHERE email = '<e-posta>' AND age_verified;`
    (denetim kaydı yazılmaz).
- [ ] Doğrula: giriş yapılmış hesapla `https://kidspot.app/yonetim` açılıyor. Sonraki adminler
      `POST /admin/users/:id/role` ile atanır.

### 3.5 Smoke test kontrol listesi

- [ ] `https://api.kidspot.app/api/v1/health` → `status: ok`; `/api/v1/health/ready` → `status: ok`,
      `checks.database: ok`, `checks.supabaseAuth: ok`.
- [ ] Ana sayfada **gerçek** veri görünüyor (örnek/demo veri değil; API'ye ulaşılamazsa site örnek veriye düşer).
- [ ] **Kayıt e-postası geliyor** (Resend üzerinden, spam'e düşmüyor, gönderen `no-reply@kidspot.app`);
      bağlantı `/auth/callback` üzerinden siteye döner; onboarding tamamlanır.
- [ ] **Şifre sıfırlama:** `/sifremi-unuttum` → e-posta (KidSpot şablonuyla) → bağlantı `/sifre-yenile`'ye götürür
      → yeni şifreyle giriş. EN sürüm: `/en/auth/callback` ve `/en/reset-password`.
- [ ] **Yorum + fotoğraf:** bir mekana yorum ve fotoğraf gönderin → yorum `pending` → `/yonetim` panelinde
      onaylayın → yorum ve foto sitede görünüyor (foto adresi `<ref>.supabase.co/storage/v1/object/public/review-photos/...`).
- [ ] **CSP:** tarayıcıda geliştirici konsolu açıkken ana sayfa, mekan sayfası (harita dahil), giriş ve foto
      yükleme gezilir: **CSP/CORS hatası yok.** (CORS hatası → `CORS_ORIGINS`; CSP hatası → `NEXT_PUBLIC_*` adresleri.)
- [ ] **Analitik yalnızca onayla:** çerez bannerında "Tümünü reddet" seçiliyken ağ sekmesinde `posthog` isteği yok;
      "Tümünü kabul et" sonrası var. Sentry çerezsiz çalışır (reddetseniz de hata raporu gidebilir; gizlilik
      metni bunu belirtir).
- [ ] **Hesap silme:** test hesabıyla `DELETE /users/me` akışı çalışır (30 gün sonra purge, bölüm 4.3).
- [ ] Sentry'ye test hatası düşüyor (geliştirici yapay bir 5xx üretebilir) ve olayda IP adresi **görünmüyor**.

---

## 4. Yayın sonrası

### 4.1 Yedekleme

- [ ] **Railway PostgreSQL:** Railway'de yedekleme özelliği/planı kullanın (hizmet bölümünde "Backups";
      plana göre değişir, **Doğrulayın**). Yoksa geliştirici düzenli `pg_dump` zamanlaması kurar.
- [ ] **Supabase:** Pro planda günlük yedekler panelde (Database > Backups) bulunur; Free planda bu garanti
      yoktur. Auth kullanıcıları ve `review-photos` dosyaları buradadır; Storage dosyaları veritabanı yedeğinin
      içinde **olmayabilir** (**Doğrulayın**).
- [ ] **Geri yükleme denemesi:** yedeği ayrı bir boş veritabanına geri yükleyin ve uygulamanın ona bağlanıp
      açıldığını doğrulayın. Yedek, geri yüklenmedikçe yedek sayılmaz. Her 3 ayda bir tekrarlayın.

### 4.2 İzleme

- [ ] Sentry uyarıları: yeni hata + hata artışı e-postaya.
- [ ] Uptime: `/api/v1/health/ready` her 5 dakikada kontrol (bölüm 2.8); `503` bildirim üretir.
- [ ] Log: Railway > API servisi > Logs. JSON loglarda `requestId` ile kullanıcı raporu eşleştirilir
      (README "Gözlemlenebilirlik"). `/health*` istekleri loglanmaz.

### 4.3 Purge job'ın çalıştığını görme

- [ ] API her gün **03:30**'da (sunucu saati) kalıcı silme işini çalıştırır (`PURGE_JOB_ENABLED` production'da
      varsayılan açık). Railway loglarında şu satırları arayın: `Purge finished: due=<n> purged=<n> failed=<n>`,
      `Purged user ...`, `Purge of user ... incomplete` (uyarı; sonraki gün tekrar denenir) ve
      `Another purge run holds the advisory lock; skipping.` (normaldir, başka bir kopya çalışıyor demektir).
- [ ] Hatalar Sentry'ye `job=purge` etiketiyle de düşer. `failed` sürekli sıfırdan büyükse geliştiriciye bildirin
      (KVKK/GDPR silme yükümlülüğü).
- [ ] Elle çalıştırma gerekirse: imajda `node dist/modules/purge/purge.cli.js`.

### 4.4 Anahtar ve sır yenileme takvimi

| Ne | Ne zaman | Not |
|---|---|---|
| **Apple "Sign in with Apple" client secret (JWT)** | **En geç 6 ayda bir** (takvime 5. ayda hatırlatma) | Süre dolunca Apple ile giriş sessizce bozulur. AUTH-PROVIDERS.md §4 |
| Supabase `service_role` key, DB şifresi | Yılda bir veya sızıntı şüphesinde | Yenileyince Railway env'ini güncelleyip yeniden dağıtın |
| Sentry auth token, Resend API anahtarı | Yılda bir | Resend yenilenince Supabase SMTP şifresini de güncelleyin |
| Google OAuth client secret | Sızıntı şüphesinde | |
| Alan adı | Yıllık yenileme (otomatik yenilemeyi açın) | Süresi dolan alan adı her şeyi durdurur |

### 4.5 Maliyet alarmları

- [ ] Railway: harcama limiti/uyarısı (Usage / Billing); Supabase: spend cap ve kullanım e-postaları;
      Vercel: Spend Management uyarısı; Resend/PostHog/Sentry: kota %80 uyarıları.
      Aylık toplam için bir üst sınır belirleyin (ör. bölüm 0'daki önerilen aralığın 1,5 katı).

---

## 5. Yayından önce hukuki/ürün kontrolü (yayın engelleyici)

**Bu maddeler bitmeden herkese açık yayın yapmayın.**

- [ ] **[YAYIN ENGELLEYİCİ]** Gizlilik (`/gizlilik`) ve Kullanım Koşulları (`/kullanim-kosullari`) sayfalarındaki
      **`[Şirket Unvanı]`** ve benzeri boş alanlar (unvan, adres, iletişim/KEP, VERBİS durumu vb.) doldurulmalı
      (EKSIKLER.md'de açık madde).
- [ ] **[YAYIN ENGELLEYİCİ]** Yasal metinler bir **hukukçu tarafından** gözden geçirilmeli (KVKK aydınlatma,
      açık rıza, çerez politikası, çocuk fotoğrafı/içeriği).
- [ ] **[YAYIN ENGELLEYİCİ]** **Saklama süreleri gerçek ayarlarla eşleşmeli.** Gizlilik metni şunları der:
      analitik olaylar en fazla **12 ay** (PostHog ayarı, bölüm 2.6), hata raporları en fazla **90 gün**
      (Sentry, bölüm 2.7), hesap silme sonrası kalan veriler **30 gün**, erken erişim listesi lansmandan sonra
      en geç **12 ay**, çerez tercihi **6 ay**. Panel ayarları ve metin birbirini tutmuyorsa biri düzeltilmelidir.
- [ ] **[YAYIN ENGELLEYİCİ]** **IP saklama** PostHog ve Sentry'de **kapalı** olmalı (bölüm 2.6, 2.7); gizlilik metni
      buna dayanır.
- [ ] **[YAYIN ENGELLEYİCİ]** **Yaş politikası kararı** (EKSIKLER.md: "Yaş politikası ile yol haritası çelişiyor"):
      kod yalnızca **18+** üyeliğe izin verir, yol haritası ise ebeveyn onayı akışı öngörür. Karar verilmeli;
      18+ kalacaksa yol haritası, 18+ uyumlu metinler ve ürün sözü buna göre güncellenmeli.
- [ ] Çocuk içeren fotoğraflar: otomatik yüz tespiti yok, yalnızca manuel moderasyon kuyruğu var; `review-photos`
      bucket'ı **public** (EKSIKLER.md). Bu riski bilerek kabul edin veya yayın sonrası önceliğe alın.
- [ ] Supabase, Railway, Vercel, Resend, PostHog, Sentry için **veri işleme sözleşmesi (DPA)** ve veri aktarımı
      (yurt dışı) bilgilendirmesi hukukçuyla netleştirilmeli.

---

## 6. Geliştiriciye iletilecekler tablosu

| Değer | Nereden | Gizli mi? |
|---|---|---|
| Alan adı (ör. `kidspot.app`) | Satın aldığınız kayıt firması | Hayır, iletin |
| DNS yönetim paneline erişim (veya kayıtları siz eklersiniz) | Alan adı sağlayıcısı | **Gizli: parolayı iletmeyin;** davet/yetki verin |
| Supabase Project URL (`https://<ref>.supabase.co`) ve proje referansı `<ref>` | Supabase > Project Settings > API | Hayır, iletin |
| Supabase `anon` / publishable key | Supabase > Project Settings > API | Hayır (public), iletebilirsiniz |
| Supabase `service_role` key | Supabase > Project Settings > API | **EVET, panele girin (Railway `SUPABASE_SERVICE_ROLE_KEY`), iletmeyin** |
| Supabase DB şifresi | Supabase proje oluştururken | **EVET, panele girin / iletmeyin** |
| Supabase JWT secret (yalnızca HS256 legacy proje) | Supabase > JWT Keys | **EVET, panele girin** |
| Railway DB bağlantı dizesi (`DATABASE_URL`) | Railway > PostgreSQL > Variables/Connect | **EVET, panele girin (referans değişken), iletmeyin** |
| API adresi (`https://api.kidspot.app/api/v1`) | Siz belirlersiniz | Hayır, iletin |
| Vercel proje adı / ekip adı | Vercel | Hayır, iletin (ve geliştiriciyi projeye davet edin) |
| Resend API anahtarı / SMTP şifresi | Resend > API Keys | **EVET, yalnızca Supabase SMTP alanına girin, iletmeyin** |
| Resend alan adı doğrulama durumu | Resend > Domains | Hayır, "Verified" olduğunu bildirin |
| PostHog proje anahtarı (`phc_...`) ve host (`https://eu.i.posthog.com`) | PostHog > Project settings | Hayır (tarayıcıya gömülür), iletebilirsiniz |
| `NEXT_PUBLIC_ANALYTICS_HASH_SALT` için rastgele metin | Siz üretirsiniz | Gizli sayılmaz ama gereksiz paylaşmayın; Vercel'e siz girebilirsiniz |
| Sentry API ve web DSN'leri | Sentry > Project > Client Keys (DSN) | Hayır (düşük risk), iletebilirsiniz |
| Sentry org ve proje slug'ları | Sentry URL'si | Hayır, iletin |
| Sentry auth token (kaynak harita) | Sentry > Settings > Auth Tokens | **EVET, Vercel `SENTRY_AUTH_TOKEN`'a girin, iletmeyin** |
| Google client ID | Google Cloud Console | Hayır (public), iletebilirsiniz |
| Google client secret | Google Cloud Console | **EVET, Supabase paneline girin** |
| Apple Services ID, Team ID, Key ID | Apple Developer | Hayır, iletebilirsiniz |
| Apple `.p8` anahtarı ve üretilen client secret (JWT) | Apple Developer / üretim betiği | **EVET, yalnızca Supabase paneline girin** |
| Uptime izleyici bildirim e-postası | Sizin | Hayır |
| Yasal alan bilgileri (unvan, adres, KEP, VERBİS) | Siz / hukukçu | Hayır, iletin |
| Yaş politikası kararı (18+ kalacak mı?) | Siz | Hayır, iletin |

---

## 7. İlgili belgeler

- [docs/AUTH-PROVIDERS.md](AUTH-PROVIDERS.md): Google / Apple girişi, Supabase URL ve SMTP ayrıntıları.
- [README.md > Deploy](../README.md#deploy): Docker imajı, migration komutu, `TRUST_PROXY`.
- [README.md > Gözlemlenebilirlik](../README.md#gözlemlenebilirlik): loglar, `requestId`, Sentry, sağlık uçları.
- [README.md > Moderasyon](../README.md#moderasyon): `/admin/*` uçları, `admin:grant`.
- [README.md > Purge (kalıcı silme)](../README.md#purge-kalıcı-silme): 30 günlük silme işi.
- `services/api/.env.example` ve `apps/web/.env.example`: tüm ortam değişkenlerinin kaynağı.
- `EKSIKLER.md`: yayın öncesi açık maddeler.
