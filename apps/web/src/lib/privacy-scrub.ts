/**
 * Shared PII scrubbing for error reports (Sentry) and analytics (PostHog).
 * Pure functions, no SDK imports, so they can be unit-tested and used from any runtime.
 */

const REDACTED = '[redacted]';

/** Query/hash parameters that can carry a location, an identity or a credential. */
const SENSITIVE_EXACT = new Set(['lat', 'lng', 'lon', 'long', 'latitude', 'longitude', 'email', 'code', 'state', 'otp', 'key']);
const SENSITIVE_PATTERN = /token|secret|password|passwd|auth|session|email|e-mail|jwt|apikey/i;

export function isSensitiveParam(name: string): boolean {
  const lower = name.toLowerCase();
  return SENSITIVE_EXACT.has(lower) || SENSITIVE_PATTERN.test(lower);
}

const PLACEHOLDER_ORIGIN = 'http://scrub.invalid';

/**
 * Redacts sensitive query values and drops the URL fragment when it looks like
 * `key=value` data (OAuth implicit/recovery flows put tokens there).
 * Relative URLs stay relative. Unparseable input loses its query and fragment.
 */
export function scrubUrl(input: string): string {
  const relative = !/^[a-z][a-z0-9+.-]*:/i.test(input);
  try {
    const url = new URL(input, PLACEHOLDER_ORIGIN);
    for (const name of new Set(url.searchParams.keys())) {
      if (isSensitiveParam(name)) url.searchParams.set(name, REDACTED);
    }
    if (url.hash.includes('=')) url.hash = '';
    // Credentials in the URL (https://user:pass@host) are never useful.
    url.username = '';
    url.password = '';
    return relative ? `${url.pathname}${url.search}${url.hash}` : url.toString();
  } catch {
    return input.split(/[?#]/)[0] ?? '';
  }
}

/** Keys whose whole value is a query string / form payload: dropped, not partially redacted. */
const DROP_KEYS = new Set(['http.query', 'url.query', 'query', 'query_string', 'http.fragment', 'body', 'data', 'value']);

/** Scrubs a free-form `data` bag (breadcrumbs, span attributes): URLs are redacted, query bags dropped. */
export function scrubData<T extends Record<string, unknown> | undefined>(data: T): T {
  if (!data) return data;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (DROP_KEYS.has(key)) continue;
    out[key] = typeof value === 'string' && /^(https?:\/\/|\/)/.test(value) ? scrubUrl(value) : value;
  }
  return out as T;
}

/** Scrubs a flat PostHog property bag: URL-valued `$…`/`…url…` properties lose sensitive query values. */
export function scrubProperties<T extends Record<string, unknown>>(properties: T): T {
  const out: Record<string, unknown> = { ...properties };
  for (const [key, value] of Object.entries(out)) {
    if (typeof value === 'string' && /^https?:\/\//.test(value) && (key.startsWith('$') || /url|referrer/i.test(key))) {
      out[key] = scrubUrl(value);
    }
  }
  return out as T;
}
