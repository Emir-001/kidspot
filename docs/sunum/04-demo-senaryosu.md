# 04 — Canlı demo senaryosu (5–7 dakika, önce mobil görünüm)

## A. Demodan önceki gün (bir kez)

### A1. Ortam dosyaları var mı?
- `services/api/.env` (kopya: `services/api/.env.example`). İçinde `SUPABASE_URL` ve `SUPABASE_SERVICE_ROLE_KEY` dolu olmalı
  (değerler: `npx supabase status -o env` → `API_URL`, `SERVICE_ROLE_KEY`). `RATE_LIMIT_SKIP_IPS=127.0.0.1,::1` olmalı.
- `apps/web/.env.local`: `NEXT_PUBLIC_API_URL=http://localhost:3000/api/v1`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Bu dosyalardaki anahtarları **ekrana yansıtma, slayta koyma**. Service role anahtarı her şeye yetkilidir.

### A2. Demo hesapları — seed hazır veriyor
`npm run db:seed` (Supabase çalışırken ve `services/api/.env` içinde `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` doluyken)
giriş yapılabilen **iki yerel test hesabı** oluşturur (`services/api/src/database/seed.ts:596-599`, oluşturma `:607-632`, çağrı `:849`):

| Rol | E-posta | Şifre |
|---|---|---|
| Veli (parent) | `elif@kidspot.dev` | kök `README.md` → "Local demo accounts" tablosu |
| Admin | `admin@kidspot.dev` | aynı tablo |

- Bunlar **yalnızca yerel** test değerleridir; seed onları yalnızca yerel bir Supabase adresine karşı oluşturur ve her
  seed çalışmasında şifreleri README'deki değerlere geri döndürür (README "Local demo accounts").
- İkisinin profili seed'de onboarded (`age_verified = TRUE`: admin `seed.ts:728-732`, veliler `:735-741`), admin rolü seed'den gelir;
  `admin:grant` gerekmez.
- Seed'deki diğer profillerin (owner, diğer veliler) auth kullanıcısı yoktur, onlarla giriş yapılamaz.
- Elif seed'de 101, 103, 110, 116, 121 numaralı mekanlara yorum yazmış (`seed.ts:646-670`). Demoda yorum için
  **Moda Sahil Çocuk Parkı** (104) kullan; yoksa 409 `review_exists` alırsın. Prova sonrası yorumu hesap sayfasından sil
  (onay diyaloğuyla), ki asıl demoda yeniden yazabilesin.
- Kayıt akışını göstermek istersen (opsiyonel) yeni bir adresle `/kayit` → Mailpit (`http://127.0.0.1:54324`) → link.
  Şifre kurala uymalı (en az 8, büyük + küçük harf + rakam).
- Masaüstüne 5 MB'tan küçük bir JPEG koy (`demo-foto.jpg`, ör. bir park fotoğrafı, içinde çocuk yüzü olmasın).

### A3. Yedek ekran görüntüleri
Başka bir ajan `docs/sunum/ekranlar/` klasörüne ekran görüntülerini koyacak. Demo öncesi klasörü aç, her adımın bir
görüntüsü var mı bak. Yoksa A2'den sonra her adımda kendin al (Windows: `Win + Shift + S`).

---

## B. Demodan hemen önce kontrol listesi (sırayla, ~5 dk)

Komutlar `README.md` ve `package.json` scriptlerinden doğrulandı. Hepsi **repo kökünden** (`kidspot/`), ayrı terminal sekmelerinde.

| # | Adım | Komut / eylem | Başarılı ise |
|---|---|---|---|
| 1 | Docker Desktop'ı aç | Başlat menüsü → Docker Desktop; bekle | `docker info` bir `Server Version` satırı yazar |
| 2 | Uygulama veritabanı (PostGIS) | `docker compose -f infrastructure/docker-compose.yml up -d` | `docker ps` içinde `kidspot-postgres` "healthy" |
| 3 | Supabase (auth + storage + Mailpit) | `npx supabase start` | Sonunda URL listesi; `http://127.0.0.1:54323` (Studio) açılır |
| 4 | Migration + seed (Supabase **açıkken**; yeni migration'lar 014–015 için her seferinde çalıştır) | `npm run db:migrate` sonra `npm run db:seed` | Seed "Seeded ... venues" ve "Demo sign-in accounts ready: elif@kidspot.dev, admin@kidspot.dev." yazar; ikisi de tekrar çalıştırılabilir (idempotent) |
| 5 | API | `npm run api:dev` | Logda `listening on http://localhost:3000/api/v1` |
| 6 | Web | `npm run web:dev` | `http://localhost:3001` açılır |
| 7 | Sağlık kontrolü | Tarayıcıda `http://localhost:3000/api/v1/health` ve `.../health/ready` | `/health/ready` → `{"status":"ok","checks":{"database":"ok","supabaseAuth":"ok"},...}`; `503` ise hangi `fail` olduğuna bak |
| 8 | Mailpit açık mı | `http://127.0.0.1:54324` | Gelen kutusu görünür |
| 9 | İki demo hesabı ile giriş çalışıyor mu | Normal pencerede `elif@kidspot.dev`, gizli pencerede `admin@kidspot.dev` ile giriş | Hesap sayfası / `/yonetim` açılır |
| 10 | Mobil görünüm | Chrome DevTools (`F12`) → `Ctrl+Shift+M` → iPhone 12 Pro (390×844) | Altta 4 sekmeli menü görünür |
| 11 | Konum taklidi ("Yakınımda" için) | DevTools → `⋮` → More tools → Sensors → Location: Custom, lat `40.99`, lng `29.03` (Kadıköy/Moda) | |
| 12 | Sekmeler hazır | Sekme 1: `http://localhost:3001` (mobil), Sekme 2: gizli pencere `/yonetim` (admin), Sekme 3: Mailpit, VS Code `services/api/src/modules/reviews/reviews.service.ts` açık | |

Sık sorunlar: Port 5432 doluysa başka bir Postgres çalışıyordur (kapat). `npx supabase start` hata verirse Docker Desktop
tam açılmamıştır, 30 sn bekleyip tekrar dene. Web "örnek veri" uyarısı gösteriyorsa API kapalıdır (adım 5).

---

## C. Demo akışı (mobil görünümde başla)

Süreler yaklaşık. **Kalın** = ekranda yaptığın, *italik* = söyleyeceğin (İngilizce).

### 1. Ana sayfa ve mobil kabuk (0:00–0:45)
- **`http://localhost:3001` aç (mobil görünüm). Aşağı kaydır, alttaki sekme çubuğunu göster.**
- *"This is KidSpot, a place finder for families with small children. The lecturer asked for a strong mobile experience,
  so I designed it phone-first: there is a bottom tab bar like in a native app, safe-area padding for the notch, and it can be
  installed to the home screen as a PWA."*
- (İsteğe bağlı) **DevTools → Application → Manifest** göster: `display: standalone`, ikonlar.

### 2. Keşfet: filtreler + harita (0:45–2:00)
- **Alt menüden "Keşfet" → "Filtreler" butonu → alttan açılan panelde: tür "Oyun parkı", yaş "3–5", "Şu an açık" → sonuçları göster.**
- **Adres çubuğunu göster:** `?tur=playground&yas=3-5&acik=1`. ("Şu an açık" mekanın kendi saat dilimine göre hesaplanır; demo saatinde sonuç boşsa bu filtreyi kaldır.)
- *"All filter state lives in the URL, so the link can be shared and refresh or back always shows the same result. The filter
  form is a real GET form; on the server, Next.js parses the URL, calls `GET /venues` on the NestJS API, and the API validates
  every parameter with a DTO before building the query."*
- **"Yakınımda" butonuna bas** (konum taklidi açık) → mesafeler görünür.
- *"Near me sends my coordinates — rounded to about 100 metres for privacy — and the API uses PostGIS `ST_DWithin` with a
  spatial index to find places within 5 km and sorts them by `ST_Distance`."*
- **Alt menüden "Harita" → tam ekran harita, bir işaretçiye dokun.**

### 3. Mekan detayı (2:00–2:30)
- **"Moda Sahil Çocuk Parkı"na gir.** Açılış saatleri, kategori puanları, mini harita, yorumlar.
- *"Venue pages are rendered on the server and regenerated periodically, which is good for SEO and fast on phones."*

### 4. Fotoğraflı yorum yaz (2:30–3:45) — hesap: `elif@kidspot.dev`
- **"Yorum yaz" → yıldız ver, 20+ karakterlik temiz bir yorum yaz, `demo-foto.jpg` ekle → "Gönder".**
- Yükleme ilerlemesi görünür, sonra "yorumun yayında, fotoğraf onay bekliyor" türü bir mesaj.
- *"The photo goes directly from the browser to Supabase Storage using a signed upload URL that the API issued — the file
  never passes through my server. The API then checks that every photo URL belongs to this user and this venue, inserts the
  review and its photos in one transaction, and sets the photo to `pending`. Public lists only show approved photos."*
- **Aynı yorumu ikinci kez yazmaya çalışma.** Bunun yerine sözlü: *"There is a unique constraint on (venue, user), so a
  second review from the same person — even two tabs at the same time — returns 409."*

### 5. Admin onayı (3:45–4:45) — hesap: `admin@kidspot.dev` (gizli pencere)
- **`/yonetim` → "Fotoğraflar" sekmesi → yeni fotoğraf → "Onayla".**
- (Göstermek için) **başka bir bekleyen öğede "Reddet"e bas → onay diyaloğu açılır → "İptal".**
- *"Admin routes check the role from the database on every request, not from the token. Approving is one click because it
  is reversible; rejecting deletes the file, so it asks for confirmation. Every decision is written to an audit table in the
  same transaction. If two admins decide the same photo at once, the row is locked with SELECT FOR UPDATE, so the second
  one waits and sees the first decision: if reject won, the approve gets 409 photo_rejected; if approve won, the reject
  still succeeds — an admin may revoke an approval — and the file is deleted."*
- **Elif'in penceresine dön → Hesap sayfası → yorumun fotoğraf rozeti "onaylı".**
  (Public mekan sayfası önbellekli olabilir, bkz. `02-istek-yolculugu.md` (c) adım 6; gerekirse sayfayı yenile.)

### 6. Hesap silme onayı (4:45–5:15) — SİLME, sadece göster
- **Hesap → "Hesabımı sil" → diyalog: "Anladım" kutusu işaretlenmeden onay butonu pasif → "İptal".**
- *"Irreversible actions use a modal confirmation. Deleting the account also needs an explicit checkbox. On the server it
  soft-deletes the profile immediately, hides the reviews, deletes the photos and the auth user, and a nightly job purges the
  rest after 30 days, protected by an advisory lock so only one instance runs it."*

### 7. Kod kısa turu (5:15–6:30)
- **VS Code: `services/api/src/modules/reviews/reviews.service.ts` → `create` fonksiyonu (≈ satır 292–336).**
  *"Transaction, unique constraint mapped to 409."*
- **`services/api/src/modules/admin/admin.service.ts` → `resolveReport` (≈ satır 540–607), `setLock('pessimistic_write')`.**
- **`services/api/src/modules/venues/venues.service.ts` → `applyListFilters` (≈ satır 162–205): bound parameters, PostGIS fragment;
  aynı dosyada `update` (≈ satır 482–497): optimistic locking, `WHERE id = :id AND version = :version` → 409 `version_conflict`.**
- **`services/api/src/database/migrations/014_venue_rating_lock.sql` satır 14–22: puan trigger'ında `FOR NO KEY UPDATE`.**
- **`supabase/config.toml` satır 186–190: şifre politikası.**

### 8. (Opsiyonel, ~2–3 dk) Eşzamanlılık kanıtı — terminal
En güçlü kanıt bu: eşzamanlılık kriterini canlı gösterir. Zaman varsa 8a'yı, çok kısıtlıysa 8c'yi yap.

**8a. `e2e-concurrency.mjs` — 5 gerçek yarış senaryosu, her biri 5 kez (~2 dk)**
Önkoşul: API çalışıyor, Supabase açık, `services/api/.env` içinde `SUPABASE_*` ve `DATABASE_URL` dolu. Script anahtarları
ekrana basmaz, oluşturduğu her şeyi (kullanıcılar, yorumlar, fotoğraflar, raporlar, denetim satırları) sonunda siler
(`services/api/scripts/e2e-concurrency.mjs:1-31`). Yorum yazma limiti (10/dk) yüzünden istekleri kendisi aralıklar, bu yüzden ~2 dk sürer.

```bash
node services/api/scripts/e2e-concurrency.mjs
```
Beklenen çıktı: beş `PASS ... (5/5 iterations)` satırı ve `ALL CHECKS PASSED`. Senaryolar (dosya başı yorumu `:7-17`):

| | Senaryo | Beklenen | Mekanizma |
|---|---|---|---|
| a | İki admin aynı şikayeti aynı anda çözer | bir `200`, bir `409 report_closed`, tek denetim satırı | `FOR UPDATE` |
| b | Aynı fotoğrafa aynı anda onay + red | sıralı sonuç: red önce → onay `409 photo_rejected`; onay önce → red yine `200` (onay geri alınır); her iki durumda foto `rejected`, dosya silinmiş | `FOR UPDATE OF p` |
| c | Aynı kullanıcı aynı yoruma 5 kez aynı anda "faydalı" | sayaç tam +1, tek oy satırı | PK + `ON CONFLICT DO NOTHING` + atomik artış |
| d | Aynı kullanıcı aynı mekana aynı anda iki yorum | bir `201`, bir `409 review_exists`, tek satır | UNIQUE kısıt |
| e | Aynı yeni kullanıcı için iki paralel `POST /auth/sync` | ikisi de `200`, tek `users` satırı | `ON CONFLICT` + `FOR UPDATE` |

*"These requests are fired together with Promise.all, five times each. Every scenario ends in a consistent state, and the
database — not application code — decides who wins."*

**8b. `race-rating.mjs` — puan ortalaması yarışı (migration 014), ~10 sn**
20 paralel bağlantı aynı mekana aynı anda yorum ekler / bekleyen 20 yorumu aynı anda yayınlar, 20 tur; sonra kayıtlı
`review_count`/`average_rating` gerçek değerle karşılaştırılır (`services/api/scripts/race-rating.mjs:1-17`). Doğrudan yerel DB'ye
bağlanır, yerel olmayan host'u reddeder, kendi test verisini siler.
```bash
node services/api/scripts/race-rating.mjs
```
Beklenen: ilk satırda `refresh_venue_rating LOCKS the venue row (014)`, sonda `ALL ROUNDS CORRECT`.
*"Before migration 014 this script showed 0 of 20 rounds correct — twenty simultaneous reviews could leave review_count at 1.
After locking the venue row in the trigger, 20 of 20 are correct."* (Ölçüm `docs/ORM.md:283-286`.)
"Önce" halini canlı gösterme: bunun için 015 ve 014'ü geri almak gerekir (`npm run db:revert` iki kez; 015'in geri alınması
`venues.version` sütununu siler ve çalışan API'nin mekan detayını bozar). İstersen yalnızca provada dene, sonra `npm run db:migrate`.

**8c. Tek komutluk mini kanıt (30 sn, `curl`)**
Önkoşul: `services/api/.env` içinde `NODE_ENV=development` ve `DEV_AUTH_BYPASS=true` (örnek dosyadaki varsayılan).
Seed'deki "Demo Venue Owner" (`00000000-0000-4000-8000-000000000001`, onboarded, `seed.ts:720-725`) yorum yazmadığı
"Moda Sahil Çocuk Parkı"na (`...000000000104`) **aynı anda iki** yorum gönderilir (Git Bash):

```bash
for i in 1 2; do
  curl -s -o /dev/null -w "%{http_code}\n" -X POST \
    http://localhost:3000/api/v1/venues/00000000-0000-4000-8000-000000000104/reviews \
    -H "x-dev-user-id: 00000000-0000-4000-8000-000000000001" \
    -H "Content-Type: application/json" \
    -d '{"overallRating":5,"comment":"Eszamanlilik testi icin yazilmis bir deneme yorumu."}' &
done; wait
```
Beklenen: bir satır `201`, bir satır `409`. (İki istek tam aynı anda olmasa da sonuç aynıdır; garantiyi veritabanı verir.)

Temizlik (yalnızca yerel veritabanı; bu kullanıcının başka yorumu yok):
```bash
docker exec kidspot-postgres psql -U kidspot -d kidspot -c "DELETE FROM reviews WHERE user_id = '00000000-0000-4000-8000-000000000001';"
```

### 9. Kapanış (6:30–7:00)
- *"To summarise: Next.js for server-rendered, mobile-first pages; NestJS with TypeORM and PostGIS for the API; Supabase for
  authentication and password hashing; and concurrency handled by the database with transactions, locks and constraints.
  Next steps are offline support with a service worker and the native Flutter app."*

---

## D. Plan B — bir şey bozulursa

| Sorun | Hızlı çözüm (≤ 30 sn) | Olmazsa |
|---|---|---|
| Docker / Supabase açılmıyor | Docker Desktop'ı yeniden başlat, `npx supabase start` | `docs/sunum/ekranlar/` görüntüleriyle anlat; kodu VS Code'da göster |
| Web "örnek veri" uyarısı gösteriyor | API terminaline bak, `npm run api:dev` yeniden | Örnek veriyle keşif/harita yine çalışır — bu da bir özellik: *"the site falls back to bundled sample data when the API is down"* (`apps/web/src/lib/data.ts:46-59`) |
| Giriş olmuyor (`/health/ready` → `supabaseAuth: fail`) | `npx supabase status` | Yorum/admin adımlarını ekran görüntüleriyle anlat |
| Demo hesabıyla giriş olmuyor | Supabase açıkken `npm run db:seed` tekrar (şifreleri README değerlerine sıfırlar) | Ekran görüntüleriyle devam et |
| (Opsiyonel kayıt adımı) doğrulama e-postası gelmiyor | Mailpit'i yenile; GoTrue e-posta limiti var | Seed'deki demo hesabıyla devam et |
| Fotoğraf yüklenemiyor | Dosya > 5 MB veya HEIC olabilir → JPEG seç | Fotoğrafsız yorum yaz, foto onayını ekran görüntüsüyle göster |
| Harita boş (internet yok) | Karolar `tiles.openfreemap.org`'dan gelir, internet gerekir | Liste görünümünde kal: *"the map is never the only way to reach content"* |
| Konum izni çıkmıyor | DevTools Sensors ayarını kontrol et | Şehir filtresiyle devam et (`?sehir=istanbul`) |
| `e2e-concurrency.mjs` FAIL veriyor | Çıktıdaki senaryo adını oku; API/Supabase açık mı | 8c'ye geç veya `docs/ORM.md` §5'teki doğrulanmış sonuçları göster |
| Demo yavaş / zaman azaldı | Adım 6 ve 8'i atla | — |

Genel kural: bir şey bozulursa sakin ol, ne olması gerektiğini anlat, ilgili kodu aç. Hocanın amacı kodu anladığını görmek.
