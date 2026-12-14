# KidSpot — Sunum ve çalışma materyali

Ders: *Internet Applications – laboratory* (Maciej Piernik). Sunum dili İngilizce; bu notlar Türkçe, teknik terimler
ilk geçtiği yerde parantez içinde İngilizce.

## Dosyalar

| Dosya | Ne için | Ne zaman oku |
|---|---|---|
| [01-mimari.md](01-mimari.md) | Mimari diyagramı, her parçanın görevi, klasör haritası, ER diyagramı | İlk |
| [02-istek-yolculugu.md](02-istek-yolculugu.md) | Üç akış dosya:satır ile: kayıt/giriş, keşif+harita, fotoğraflı yorum+moderasyon | Kodu açıp yanında oku |
| [03-kriterler.md](03-kriterler.md) | Her ders kriteri → kodda nerede + sesli söylenecek cümleler | Sunumdan 2 gün önce |
| [04-demo-senaryosu.md](04-demo-senaryosu.md) | 5–7 dk canlı demo, kontrol listesi, Plan B | Bir gün önce prova et |
| [05-soru-cevap.md](05-soru-cevap.md) | 48 olası soru (32b dahil), İngilizce cevap + Türkçe açıklama, tuzak sorular | Son gece |
| [hoca-eposta.md](hoca-eposta.md) | Hocaya yapay zeka kullanımı ve ham SQL için e-posta taslağı | Hemen (cevap zaman alır) |
| `ekranlar/` | Yedek ekran görüntüleri (başka bir ajan hazırlıyor) | Demo öncesi kontrol et |

Satır numaraları 14 Aralık 2026 itibarıyladır; kod değişirse birkaç satır kayabilir. Bulamazsan fonksiyon adını ara.

---

## Sunumdan önceki gece — tek sayfa

### Anahtar sayılar
| | |
|---|---|
| Uygulama | Web (Next.js 16) + REST API (NestJS 11) + PostgreSQL 16/PostGIS + Supabase Auth/Storage |
| Tablolar / entity'ler | 12 (`services/api/src/database/entities/`) |
| SQL migration | 15 (001–015), her birinin `.down.sql` geri alması var |
| Demo verisi | README'ye göre 43 mekan (İstanbul, Ankara, İzmir, Londra, Berlin), 25 yorum; giriş yapılabilen 2 hesap `elif@kidspot.dev` (veli) ve `admin@kidspot.dev` (admin), şifreler kök `README.md` "Local demo accounts" (`seed.ts:596-599`) |
| Portlar | Web 3001, API 3000 (`/api/v1`), PostGIS 5432, Supabase 54321, Studio 54323, Mailpit 54324 |
| Şifre politikası | ≥ 8 karakter, küçük + büyük harf + rakam; sunucuda (`supabase/config.toml:186-190`) |
| Şifre hash'i | bcrypt (`$2a$`, yerelde doğrulandı), Supabase GoTrue içinde; bizim API şifre görmez |
| E-posta linki | 24 saat (`otp_expiry = 86400`, `config.toml:248`) |
| Access token | 1 saat (`config.toml:168`), refresh token rotasyonu açık |
| Rate limit | Genel 120/dk/IP/rota; yorum, şikayet, foto yükleme 10/dk; bekleme listesi 5/dk |
| Fotoğraf | ≤ 4 adet, ≤ 5 MB, JPEG/PNG/WebP, admin onayına kadar `pending` |
| Yaş | 18+; yalnızca doğum yılı, en kötü durum: `yıl − doğumYılı − 1 ≥ 18` |
| Hesap silme | Anında soft delete + 30 gün sonra kalıcı silme (günlük 03:30, advisory lock) |
| İzolasyon seviyesi | READ COMMITTED (PostgreSQL varsayılanı, değiştirilmiyor) |
| Testler | API 435 jest testi / 40 suite, web 320 vitest testi / 27 dosya (doğrulandı; sunumdan önce `npm test --workspace @kidspot/api` ve `--workspace @kidspot/web` ile kesin sayıyı al) + 5 uçtan uca script (`services/api/scripts/`: `e2e-auth-review`, `e2e-moderation`, `e2e-concurrency`, `race-rating`, `e2e-validation`) |
| Gövde doğrulama | `null` NOT NULL alana → 400 (`IsOptionalNonNull`), `true`/dizi sayı alanına → 400 (`ToNumber`); `body-fields.ts` |
| Yorum metni | ≤ 4000 karakter (`web/lib/review-form.ts:11-13`) |

### Eşzamanlılık: 7 araç (ezberle)
1. **Transaction** — hep ya da hiç (`dataSource.transaction`).
2. **Pesimistik kilit** — `SELECT ... FOR UPDATE` (`setLock('pessimistic_write')`): iki admin aynı şikayet/fotoğraf.
3. **Optimistik kilit** — `version` sütunu (015): `PATCH /venues/:id` eski `version` ile gelirse 409 `version_conflict`
   (`venues.service.ts:485-497`). Web'de düzenleme ekranı yok, API seviyesinde.
4. **Trigger'da satır kilidi** — puan trigger'ı mekan satırını `FOR NO KEY UPDATE` ile kilitler (014). `FOR UPDATE` değil, çünkü
   FK kontrolü zaten `FOR KEY SHARE` tutuyor → `FOR UPDATE` deadlock yapardı. Ölçüm: önce 0/20, sonra 20/20 doğru.
5. **UNIQUE kısıt → 409** veya `ON CONFLICT DO NOTHING`: aynı kişi iki yorum, çift "faydalı" tıklaması.
6. **Atomik sayaç** — `helpful_count = helpful_count + 1`, oku-değiştir-yaz yok.
7. **Advisory lock** — purge işi tek instance'ta.

Kanıt scriptleri: `services/api/scripts/e2e-concurrency.mjs` (5 yarış senaryosu × 5 tur, hepsi PASS, ~2 dk) ve
`race-rating.mjs` (20 paralel yorum × 20 tur). Foto sırası: önce red → onay 409 `photo_rejected`; önce onay → red yine
başarılı (onay geri alınır, dosya silinir).

Bilinen zayıf noktalar (sorulursa dürüst söyle): mevcut şifre kontrolü yalnızca istemcide (sunucu tarafı için Supabase
`secure_password_change` + nonce gerekir, soru 46); bekleyen fotoğraflar public bucket'ta; CSP'de `unsafe-inline`; mekan
sayfası ISR önbelleği yüzünden yeni yorum gecikmeli görünebilir; service worker / offline yok; Redis ve Meilisearch
container'ları API'de kullanılmıyor; klasik PRG yok (fetch + `router.replace`, `03-kriterler.md`); web'de mekan düzenleme
ekranı yok; Flutter uygulaması bitmedi.

### Bilmen gereken 10 dosya
| # | Dosya | Bir cümle |
|---|---|---|
| 1 | `services/api/src/main.ts` | Açılış: env doğrulama, helmet, global `ValidationPipe` (whitelist), CORS |
| 2 | `services/api/src/modules/auth/supabase-jwt.service.ts` | JWT doğrulama: alg seçimi, JWKS, `aud`, `iss`, `sub` |
| 3 | `services/api/src/modules/auth/auth.service.ts` | `/auth/sync`: 18+ yaş kapısı, `ON CONFLICT` + `FOR UPDATE`, rıza kayıtları |
| 4 | `services/api/src/modules/venues/venues.service.ts` | Liste: QueryBuilder + PostGIS (`ST_DWithin`, `ST_Distance`), kelime başı önek araması, "şu an açık", alt sorgular (N+1 yok); `update` optimistik kilit |
| 5 | `services/api/src/modules/reviews/reviews.service.ts` | Yorum: transaction, unique → 409, atomik "faydalı" sayacı, foto URL sahiplik kontrolü |
| 6 | `services/api/src/modules/admin/admin.service.ts` | Moderasyon: `FOR UPDATE` kilitleri, denetim kaydı, `report_closed` / `photo_rejected` |
| 7 | `services/api/src/database/migrations/004_reviews.sql` (+ `008`, `014`, `015`) | Tablolar, CHECK'ler, puan trigger'ı (014: satır kilidi), tek-yorum kısıtı, `version` (015) |
| 8 | `supabase/config.toml` (satır 158–250) | Şifre politikası, e-posta doğrulama, 24 saat link, auth rate limit |
| 9 | `apps/web/src/lib/filters.ts` + `components/explore/filters-form.tsx` | URL ↔ filtre ↔ API parametresi; GET formu |
| 10 | `apps/web/src/components/confirm-dialog.tsx` + `lib/account-api.ts` | Onay diyaloğu; API'ye `Authorization: Bearer` ile istek |

### Sabah son kontrol
- [ ] Docker Desktop açık, `npx supabase start`, `npm run api:dev`, `npm run web:dev` (ayrıntı: `04-demo-senaryosu.md` §B)
- [ ] `/api/v1/health/ready` → `ok`
- [ ] `npm run db:migrate` + `npm run db:seed` (Supabase açıkken) → "Demo sign-in accounts ready"; `elif@kidspot.dev` ve `admin@kidspot.dev` ile giriş çalışıyor (şifreler kök `README.md`)
- [ ] (İsteğe bağlı) `node services/api/scripts/e2e-concurrency.mjs` bir kez çalıştırıldı → `ALL CHECKS PASSED`
- [ ] `demo-foto.jpg` masaüstünde
- [ ] `docs/sunum/ekranlar/` dolu
- [ ] Hocanın e-postasına cevap geldi mi?
