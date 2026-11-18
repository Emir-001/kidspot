import { afterEach, describe, expect, it, vi } from 'vitest';
import { scrubProperties, scrubUrl } from './privacy-scrub';
import { buildSentryOptions, scrubBreadcrumb, scrubSentryEvent, sentryDsn, tracesSampleRate } from './sentry-options';

afterEach(() => vi.unstubAllEnvs());

describe('scrubUrl', () => {
  it('redacts location, identity and credential params but keeps harmless ones', () => {
    const out = scrubUrl('https://kidspot.example/kesfet?lat=41.01&lng=28.97&email=a%40b.co&token=abc&code=123&sehir=istanbul');
    const params = new URL(out).searchParams;
    for (const key of ['lat', 'lng', 'email', 'token', 'code']) expect(params.get(key)).toBe('[redacted]');
    expect(params.get('sehir')).toBe('istanbul');
  });

  it('drops credential-looking URL fragments and keeps relative URLs relative', () => {
    expect(scrubUrl('/auth/callback?access_token=zzz#access_token=zzz&type=recovery')).toBe(
      '/auth/callback?access_token=%5Bredacted%5D',
    );
    expect(scrubUrl('/mekan/x#yorumlar')).toBe('/mekan/x#yorumlar');
  });
});

describe('scrubSentryEvent', () => {
  it('removes headers, cookies, body, query string and user; scrubs the URL', () => {
    const event = scrubSentryEvent({
      type: undefined,
      user: { id: '1', email: 'a@b.co', ip_address: '1.2.3.4' },
      request: {
        url: 'https://kidspot.example/en/explore?lat=41&lng=29&city=istanbul',
        headers: { cookie: 'sb-token=x', 'user-agent': 'x' },
        cookies: { a: 'b' },
        data: { password: 'p' },
        query_string: 'lat=41&lng=29',
      },
    });
    expect(event.user).toBeUndefined();
    expect(event.request?.headers).toBeUndefined();
    expect(event.request?.cookies).toBeUndefined();
    expect(event.request?.data).toBeUndefined();
    expect(event.request?.query_string).toBeUndefined();
    const url = new URL(event.request!.url!);
    expect(url.searchParams.get('lat')).toBe('[redacted]');
    expect(url.searchParams.get('lng')).toBe('[redacted]');
    expect(url.searchParams.get('city')).toBe('istanbul');
  });

  it('drops input and console breadcrumbs and scrubs navigation URLs', () => {
    const event = scrubSentryEvent({
      type: undefined,
      breadcrumbs: [
        { category: 'ui.input', message: 'input[name=email]', data: { value: 'a@b.co' } },
        { category: 'console', message: 'user a@b.co failed' },
        { category: 'navigation', data: { from: '/kesfet?lat=1', to: '/kesfet?lat=2&lng=3&sehir=izmir' } },
        { category: 'fetch', data: { url: 'https://api.example/venues?lat=1&lng=2', method: 'GET' } },
      ],
    });
    expect(event.breadcrumbs).toHaveLength(2);
    expect(JSON.stringify(event.breadcrumbs)).not.toMatch(/a@b\.co|lat=1|lat=2|lng=2|lng=3(?!&)/);
    expect(JSON.stringify(event.breadcrumbs)).toContain('sehir=izmir');
  });

  it('scrubs span descriptions and attributes of transactions', () => {
    const event = scrubSentryEvent({
      type: 'transaction' as const,
      spans: [
        {
          description: 'GET https://api.example/venues?lat=41&lng=29',
          data: { 'http.query': '?lat=41', url: 'https://api.example/venues?lat=41' },
        },
      ],
    } as never) as { spans: { description: string; data: Record<string, string> }[] };
    expect(event.spans[0]!.description).not.toMatch(/lat=41/);
    expect(event.spans[0]!.data['http.query']).toBeUndefined();
    expect(event.spans[0]!.data.url).not.toMatch(/lat=41/);
  });

  it('scrubBreadcrumb passes harmless breadcrumbs through', () => {
    expect(scrubBreadcrumb({ category: 'ui.click', message: 'button.btn' })).toEqual({ category: 'ui.click', message: 'button.btn' });
  });
});

describe('buildSentryOptions', () => {
  it('has no personal data collection, no replay and a low trace rate', () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', 'https://key@o1.ingest.de.sentry.io/2');
    const options = buildSentryOptions();
    expect(options.dsn).toBe('https://key@o1.ingest.de.sentry.io/2');
    expect(options.dataCollection).toMatchObject({ userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false });
    expect(options.tracesSampleRate).toBe(0.1);
    expect(options.traceLifecycle).toBe('static'); // keeps beforeSendTransaction effective
    expect(options).not.toHaveProperty('replaysSessionSampleRate');
    expect(options.beforeSend).toBe(scrubSentryEvent);
  });

  it('is disabled (empty DSN) without env, and the sample rate comes from env, clamped', () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_DSN', '');
    expect(sentryDsn()).toBe('');
    expect(tracesSampleRate('0.5')).toBe(0.5);
    expect(tracesSampleRate('7')).toBe(1);
    expect(tracesSampleRate('nope')).toBe(0.1);
    expect(tracesSampleRate(undefined)).toBe(0.1);
  });
});

describe('scrubProperties (PostHog)', () => {
  it('scrubs URL-valued properties only', () => {
    const out = scrubProperties({
      $current_url: 'https://kidspot.example/kesfet?lat=1&lng=2&sehir=izmir',
      $referrer: 'https://x.example/?email=a%40b.co',
      note: 'https://x.example/?lat=1',
      city: 'izmir',
    });
    expect(out.$current_url).not.toMatch(/lat=1|lng=2/);
    expect(out.$current_url).toContain('sehir=izmir');
    expect(out.$referrer).not.toContain('a%40b.co');
    expect(out.note).toBe('https://x.example/?lat=1');
    expect(out.city).toBe('izmir');
  });
});
