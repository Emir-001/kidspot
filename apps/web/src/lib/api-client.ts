import { API_TIMEOUT_MS, API_URL } from './config';

/** The API answered with a non-2xx status. */
export class ApiHttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`API responded with ${status}`);
    this.name = 'ApiHttpError';
  }
}

/** The API could not be reached (network error, DNS, timeout). */
export class ApiUnavailableError extends Error {
  constructor(cause?: unknown) {
    super('API unavailable', { cause });
    this.name = 'ApiUnavailableError';
  }
}

export interface ApiGetOptions {
  params?: URLSearchParams | Record<string, string | number | boolean | undefined>;
  /** Next.js data cache window in seconds; `0` = always fresh. */
  revalidate?: number;
  timeoutMs?: number;
}

export function buildApiUrl(path: string, params?: ApiGetOptions['params']): string {
  const url = new URL(`${API_URL}${path.startsWith('/') ? path : `/${path}`}`);
  if (params instanceof URLSearchParams) {
    params.forEach((value, key) => url.searchParams.set(key, value));
  } else if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

/** Server-side JSON GET against the KidSpot API with a hard timeout. */
export async function apiGet<T = unknown>(path: string, options: ApiGetOptions = {}): Promise<T> {
  const { params, revalidate = 300, timeoutMs = API_TIMEOUT_MS } = options;
  // Server-only secret (never NEXT_PUBLIC_) that exempts SSR calls from the API's per-IP rate limit.
  const internalKey = process.env.INTERNAL_API_KEY;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (internalKey) headers['x-internal-api-key'] = internalKey;
  let response: Response;
  try {
    response = await fetch(buildApiUrl(path, params), {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
      next: { revalidate },
    });
  } catch (error) {
    throw new ApiUnavailableError(error);
  }
  if (!response.ok) {
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    throw new ApiHttpError(response.status, body);
  }
  return (await response.json()) as T;
}
