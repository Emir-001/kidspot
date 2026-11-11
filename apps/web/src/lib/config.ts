function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

/** Base URL of the KidSpot REST API, e.g. `http://localhost:3000/api/v1`. */
export const API_URL = trimTrailingSlash(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1');

/** Public origin of this site, used for canonical URLs, sitemap and OG tags. */
export const SITE_URL = trimTrailingSlash(process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3001');

/** Server-side API request timeout. Keeps pages fast when the API is down. */
export const API_TIMEOUT_MS = 2500;

/** Revalidation window (seconds) for statically generated, data-backed pages. */
export const REVALIDATE_SECONDS = 3600;

export const PAGE_SIZE = 24;
