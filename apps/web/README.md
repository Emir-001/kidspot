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

API erişilemezse (ağ hatası, 5xx, okunamayan yanıt) sayfalar `src/lib/fallback-data.ts` içindeki
20 kurgusal mekanla çalışır. Bu durumda sayfada "örnek veri" uyarısı gösterilir, sayfalar `noindex`
olur ve sitemap'e yalnızca statik sayfalar girer.

API'nin `CORS_ORIGINS` ayarı `http://localhost:3001` içermelidir (waitlist formu tarayıcıdan POST eder).

i18n: Türkçe varsayılan ve öneksiz. İngilizce sözlük `src/i18n/dictionaries/en.ts` hazır; `/en` rotaları
eklendiğinde `src/i18n/config.ts` içindeki `publishedLocales`'e `'en'` eklenince hreflang ve sitemap
alternatifleri otomatik üretilir.
