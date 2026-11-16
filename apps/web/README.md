# @kidspot/web

KidSpot web sitesi — Next.js 16 (App Router), TypeScript, Tailwind CSS v4, MapLibre GL + OpenFreeMap (API anahtarı gerekmez).

```bash
npm install                 # repo kökünde
npm run web:dev             # http://localhost:3001
npm run build -w @kidspot/web
npm run lint  -w @kidspot/web   # eslint + tsc
npm run test  -w @kidspot/web   # vitest
```

Ortam değişkenleri (`.env.example`):

- `NEXT_PUBLIC_API_URL` — varsayılan `http://localhost:3000/api/v1`. Derleme anında gömülür.
- `NEXT_PUBLIC_SITE_URL` — canonical/sitemap/OG için kök adres, varsayılan `http://localhost:3001`.
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase Auth. Yerelde repo kökünde
  `npx supabase status -o env` (`API_URL`, `ANON_KEY`) değerlerini `apps/web/.env.local`'a yazın. Boşsa site çalışmaya
  devam eder; giriş/kayıt/yorum "yakında" durumunu gösterir.

Üyelik (Supabase Auth, yalnızca 18+): `/giris` ⇄ `/en/sign-in`, `/kayit` ⇄ `/en/sign-up`, `/hesap` ⇄ `/en/account`,
e-posta onayı ve magic link dönüşü `/auth/callback` ⇄ `/en/auth/callback` (`?next=` yalnızca site içi göreli yol kabul
eder, `src/lib/auth/next-path.ts`). Kayıt akışı: `signUp` → onay e-postası → callback → `POST /auth/sync` (kayıt
formundaki doğum yılı/onaylar onaya kadar yalnızca bu tarayıcının localStorage'ında, en fazla 7 gün). Onay linki başka
cihazda açılırsa ya da profil yoksa (`profile_incomplete`) kısa onboarding formu gösterilir. 18 altı kayıt istemcide
hiçbir şey gönderilmeden reddedilir; onboarding'de API 403 `age_restricted` ile hesabı siler. `src/proxy.ts` yalnızca
hesap sayfalarında oturumu yeniler ve oturumsuz ziyaretçiyi girişe yönlendirir. API çağrıları `src/lib/account-api.ts`
(Bearer = Supabase access token). Yerel Supabase'in `auth.additional_redirect_urls` ayarı `http://localhost:3001/**`
içermelidir; onay e-postaları Mailpit'te (http://127.0.0.1:54324).

API erişilemezse (ağ hatası, 5xx, okunamayan yanıt) sayfalar `src/lib/fallback-data.ts` içindeki
20 kurgusal mekanla çalışır. Bu durumda sayfada "örnek veri" uyarısı gösterilir, sayfalar `noindex`
olur ve sitemap'e yalnızca statik sayfalar girer.

API'nin `CORS_ORIGINS` ayarı `http://localhost:3001` içermelidir (waitlist formu tarayıcıdan POST eder).

i18n: Türkçe varsayılan ve öneksiz (`app/(tr)`), İngilizce `/en` altında (`app/en`) — iki dilin ayrı root
layout'u olduğundan `<html lang>` sunucuda doğru gelir; eşleşmeyen URL'ler `app/global-not-found.tsx`'e düşer.
Sayfa gövdeleri `src/views/` içinde ortaktır, rota dosyaları yalnızca `locale` geçirir. URL eşlemesi
`src/i18n/routes.ts`'de (`/kesfet` ⇄ `/en/explore`, `/mekan/x` ⇄ `/en/venue/x`, `/istanbul/parklar` ⇄
`/en/istanbul/parks`). hreflang (tr-TR, en, x-default) ve sitemap alternatifleri bu eşlemeden üretilir.
Yasal sayfalar yalnızca Türkçedir.

Keşfet filtreleri (URL anahtarları iki dilde aynı): `sehir`, `tur`, `yas`, `acik`, `fiyat`, `q`, `lat`/`lng`
("Yakınımda", ~100 m'ye yuvarlanır, 5 km yarıçap), `sayfa`. Yaş bandı API'ye `ageFrom`/`ageTo` (aralık çakışması)
olarak gider; API bunu 400 ile reddederse (eski sürüm) bir kez tek `age` ile tekrar denenir.
