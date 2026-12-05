import path from 'node:path';
import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';

const isProd = process.env.NODE_ENV === 'production';

/** Parses a URL env value; `null` when missing/invalid. */
function parseUrl(value: string | undefined): URL | null {
  try {
    return value ? new URL(value.trim()) : null;
  } catch {
    return null;
  }
}

const supabaseUrl = parseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
const apiUrl = parseUrl(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1');
const siteUrl = parseUrl(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3001');

/** Map style, tiles, sprites and glyphs are all served from this host (see venue-map.tsx). */
const MAP_HOST = 'https://tiles.openfreemap.org';

/** Opt-in analytics: PostHog host (EU cloud by default), only when a key is configured. */
const posthogOrigin = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim()
  ? (parseUrl(process.env.NEXT_PUBLIC_POSTHOG_HOST)?.origin ?? 'https://eu.i.posthog.com')
  : undefined;
/** Error tracking: the DSN's ingest origin, only when a DSN is configured (URL.origin drops the public key). */
const sentryOrigin = parseUrl(process.env.NEXT_PUBLIC_SENTRY_DSN)?.origin;

const isLoopback = (url: URL | null) => url !== null && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);

/**
 * Content-Security-Policy.
 *
 * Pages are statically generated / ISR, and Next can only apply a per-request
 * nonce to dynamically rendered pages. A nonce would therefore turn the whole
 * site dynamic, so `script-src` keeps `'unsafe-inline'` (Next's inline
 * bootstrap/flight scripts) instead. Everything else is locked to known origins.
 * `style-src 'unsafe-inline'` is needed for React `style=""` attributes and
 * MapLibre's runtime-inserted styles. `'unsafe-eval'` and websockets are
 * added in development only (React refresh / HMR).
 */
function contentSecurityPolicy(): string {
  const supabase = supabaseUrl?.origin;
  const api = apiUrl?.origin;
  const directives: Record<string, (string | false | undefined)[]> = {
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", !isProd && "'unsafe-eval'"],
    'style-src': ["'self'", "'unsafe-inline'"],
    // blob: = review photo previews; Supabase = uploaded photos; map host = tile/sprite images.
    'img-src': ["'self'", 'data:', 'blob:', supabase, MAP_HOST],
    'font-src': ["'self'", 'data:'],
    // Web app manifest (/site.webmanifest, /en/site.webmanifest); its icons are same-origin PNGs (img-src 'self').
    'manifest-src': ["'self'"],
    // API + Supabase (auth, storage upload PUT) + map style/tile/glyph requests + opt-in PostHog / Sentry ingest.
    'connect-src': ["'self'", api, supabase, MAP_HOST, posthogOrigin, sentryOrigin, !isProd && 'ws:', !isProd && 'wss:'],
    // MapLibre runs its tile workers from a blob: URL.
    'worker-src': ["'self'", 'blob:'],
    'child-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
    ...(isProd && siteUrl?.protocol === 'https:' ? { 'upgrade-insecure-requests': [] } : {}),
  };
  return Object.entries(directives)
    .map(([name, values]) => [name, ...Array.from(new Set(values.filter(Boolean)))].join(' '))
    .join('; ');
}

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy() },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // geolocation stays on for the "Near me" button; everything else we do not use is off.
  { key: 'Permissions-Policy', value: 'geolocation=(self), camera=(), microphone=(), payment=(), usb=()' },
  { key: 'X-Frame-Options', value: 'DENY' },
  // HSTS only in production: it would pin http://localhost to https in dev browsers.
  ...(isProd ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }] : []),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Monorepo: dependencies are hoisted to the repository root.
  turbopack: {
    root: path.join(__dirname, '..', '..'),
  },
  outputFileTracingRoot: path.join(__dirname, '..', '..'),
  // Sentry's environment name is not NEXT_PUBLIC_*, but the browser SDK needs it.
  env: { NEXT_PUBLIC_SENTRY_ENVIRONMENT: process.env.SENTRY_ENVIRONMENT ?? '' },
  experimental: {
    // Turkish (`app/(tr)`) and English (`app/en`) have separate root layouts,
    // so unmatched URLs need a standalone 404 (`app/global-not-found.tsx`).
    globalNotFound: true,
  },
  images: {
    // Uploaded review photos live in the public Supabase Storage bucket.
    remotePatterns: supabaseUrl
      ? [
          {
            protocol: supabaseUrl.protocol === 'https:' ? 'https' : 'http',
            hostname: supabaseUrl.hostname,
            ...(supabaseUrl.port ? { port: supabaseUrl.port } : {}),
            pathname: '/storage/v1/object/public/**',
          },
        ]
      : [],
    // Next 16 refuses to optimise images from loopback hosts; needed only for local Supabase.
    dangerouslyAllowLocalIP: isLoopback(supabaseUrl),
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

/**
 * Source map upload runs only when all three Sentry build variables are set;
 * otherwise the plain config is exported and the build never contacts Sentry.
 * Runtime error reporting is independent of this (see src/instrumentation*.ts).
 */
const uploadSourceMaps = Boolean(
  process.env.SENTRY_AUTH_TOKEN?.trim() && process.env.SENTRY_ORG?.trim() && process.env.SENTRY_PROJECT?.trim(),
);

export default uploadSourceMaps
  ? withSentryConfig(nextConfig, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      telemetry: false,
      silent: !process.env.CI,
      widenClientFileUpload: true,
      sourcemaps: { deleteSourcemapsAfterUpload: true },
    })
  : nextConfig;
