import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Loads next.config.ts fresh with the given env and returns its Content-Security-Policy. */
async function cspWith(env: Record<string, string>): Promise<string> {
  vi.resetModules();
  for (const key of ['NEXT_PUBLIC_POSTHOG_KEY', 'NEXT_PUBLIC_POSTHOG_HOST', 'NEXT_PUBLIC_SENTRY_DSN']) vi.stubEnv(key, '');
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  const config = (await import('../../next.config')).default;
  const rules = await config.headers!();
  const header = rules[0]!.headers.find((h) => h.key === 'Content-Security-Policy')!;
  return header.value;
}

const connectSrc = (csp: string) => csp.split('; ').find((d) => d.startsWith('connect-src '))!;

beforeEach(() => vi.unstubAllEnvs());
afterEach(() => vi.unstubAllEnvs());

describe('CSP connect-src', () => {
  it('does not mention PostHog or Sentry without env', async () => {
    const csp = await cspWith({});
    expect(csp).not.toMatch(/posthog|sentry/i);
  });

  it('is identical with and without observability env except for connect-src', async () => {
    const plain = await cspWith({});
    const withEnv = await cspWith({ NEXT_PUBLIC_POSTHOG_KEY: 'phc_x', NEXT_PUBLIC_SENTRY_DSN: 'https://k@o1.ingest.de.sentry.io/2' });
    const strip = (csp: string) => csp.split('; ').filter((d) => !d.startsWith('connect-src ')).join('; ');
    expect(strip(withEnv)).toBe(strip(plain));
  });

  it('adds the default EU PostHog host when only the key is set', async () => {
    const connect = connectSrc(await cspWith({ NEXT_PUBLIC_POSTHOG_KEY: 'phc_x' }));
    expect(connect).toContain('https://eu.i.posthog.com');
  });

  it('uses a custom PostHog host', async () => {
    const connect = connectSrc(await cspWith({ NEXT_PUBLIC_POSTHOG_KEY: 'phc_x', NEXT_PUBLIC_POSTHOG_HOST: 'http://127.0.0.1:4010/' }));
    expect(connect).toContain('http://127.0.0.1:4010');
    expect(connect).not.toContain('eu.i.posthog.com');
  });

  it('ignores a PostHog host when there is no key', async () => {
    const connect = connectSrc(await cspWith({ NEXT_PUBLIC_POSTHOG_HOST: 'https://eu.i.posthog.com' }));
    expect(connect).not.toContain('posthog');
  });

  it('adds only the Sentry ingest origin derived from the DSN (no key, no path)', async () => {
    const connect = connectSrc(await cspWith({ NEXT_PUBLIC_SENTRY_DSN: 'https://publickey@o123.ingest.de.sentry.io/456' }));
    expect(connect).toContain('https://o123.ingest.de.sentry.io');
    expect(connect).not.toContain('publickey');
    expect(connect).not.toContain('/456');
  });
});
