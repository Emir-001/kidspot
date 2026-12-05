import type { MetadataRoute } from 'next';
import { getDictionary, localeTags, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';

/** Served at `/site.webmanifest` (tr) and `/en/site.webmanifest` (en); linked from each root layout. */
export function manifestPath(locale: Locale): string {
  return locale === 'en' ? '/en/site.webmanifest' : '/site.webmanifest';
}

/**
 * Web app manifest for one locale: the installed app opens in its language.
 * Colours come from the design tokens (light theme): canvas for the splash
 * background and the browser chrome, matching the header.
 * Icons are generated from the logo by `scripts/generate-pwa-icons.mjs`.
 */
export function webManifest(locale: Locale): MetadataRoute.Manifest {
  const t = getDictionary(locale).meta;
  const home = routes(locale).home;
  return {
    id: home,
    name: t.defaultTitle,
    short_name: t.siteName,
    description: t.description,
    lang: localeTags[locale],
    dir: 'ltr',
    start_url: home,
    scope: '/',
    display: 'standalone',
    background_color: '#fbf8f3',
    theme_color: '#fbf8f3',
    categories: ['travel', 'lifestyle', 'kids'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}

export function manifestResponse(locale: Locale): Response {
  return new Response(JSON.stringify(webManifest(locale)), {
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
