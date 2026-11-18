import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const posthog = vi.hoisted(() => ({
  init: vi.fn(),
  capture: vi.fn(),
  identify: vi.fn(),
  reset: vi.fn(),
  opt_out_capturing: vi.fn(),
  opt_in_capturing: vi.fn(),
}));
vi.mock('posthog-js', () => ({ default: posthog }));

import { resetAnalyticsForTests, setAnalyticsUser, syncAnalyticsConsent, track, trackPageview } from './analytics';
import { CONSENT_COOKIE } from './cookie-consent';

const setConsent = (value: string | null) => {
  document.cookie = `${CONSENT_COOKIE}=${value ?? ''}; Path=/; ${value === null ? 'Max-Age=0' : 'Max-Age=600'}`;
};
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
  vi.stubEnv('NEXT_PUBLIC_POSTHOG_HOST', '');
  vi.stubEnv('NEXT_PUBLIC_ANALYTICS_HASH_SALT', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  Object.values(posthog).forEach((fn) => fn.mockReset());
  setConsent(null);
  localStorage.clear();
  resetAnalyticsForTests();
});

describe('analytics: no-op cases', () => {
  it('does nothing without a PostHog key, even with full consent', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', '');
    setConsent('all');
    track('search_submitted', { city: 'istanbul', type: 'all' });
    trackPageview();
    syncAnalyticsConsent();
    await flush();
    expect(posthog.init).not.toHaveBeenCalled();
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it.each([null, 'rejected', 'necessary'])('does nothing without "all" consent (%s)', async (consent) => {
    setConsent(consent);
    track('venue_viewed', { venueType: 'cafe', city: 'istanbul' });
    syncAnalyticsConsent();
    await flush();
    expect(posthog.init).not.toHaveBeenCalled();
    expect(posthog.capture).not.toHaveBeenCalled();
  });
});

describe('analytics: consent "all"', () => {
  it('initialises PostHog privately (EU host, no autocapture, no replay) and captures the event', async () => {
    setConsent('all');
    track('near_me_used', { result: 'granted' });
    await flush();

    expect(posthog.init).toHaveBeenCalledTimes(1);
    const [key, config] = posthog.init.mock.calls[0]!;
    expect(key).toBe('phc_test');
    expect(config).toMatchObject({
      api_host: 'https://eu.i.posthog.com',
      person_profiles: 'identified_only',
      autocapture: false,
      capture_pageview: false,
      disable_session_recording: true,
      disable_surveys: true,
      disable_external_dependency_loading: true,
      respect_dnt: true,
    });
    expect(posthog.capture).toHaveBeenCalledWith('near_me_used', { result: 'granted' });
  });

  it('uses the configured host and initialises only once', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_HOST', 'http://127.0.0.1:4010');
    setConsent('all');
    track('signup_started');
    await flush();
    track('signup_completed');
    syncAnalyticsConsent();
    await flush();
    expect(posthog.init).toHaveBeenCalledTimes(1);
    expect(posthog.init.mock.calls[0]![1]).toMatchObject({ api_host: 'http://127.0.0.1:4010' });
    expect(posthog.capture).toHaveBeenCalledTimes(2);
  });

  it('initialises when consent is given and syncAnalyticsConsent runs', async () => {
    setConsent('all');
    syncAnalyticsConsent();
    await flush();
    expect(posthog.init).toHaveBeenCalledTimes(1);
  });

  it('does not initialise when consent is withdrawn while the chunk loads', async () => {
    setConsent('all');
    syncAnalyticsConsent();
    setConsent('rejected');
    await flush();
    expect(posthog.init).not.toHaveBeenCalled();
  });
});

describe('analytics: consent withdrawn', () => {
  it('opts out, resets and wipes PostHog storage but keeps the opt-out flag', async () => {
    setConsent('all');
    track('signup_started');
    await flush();
    localStorage.setItem('ph_phc_test_posthog', '{"distinct_id":"x"}');
    localStorage.setItem('__ph_opt_in_out_phc_test', '0');
    localStorage.setItem('unrelated', 'keep');
    document.cookie = 'ph_phc_test_posthog=abc; Path=/';

    setConsent('necessary');
    syncAnalyticsConsent();

    expect(posthog.opt_out_capturing).toHaveBeenCalledTimes(1);
    expect(posthog.reset).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('ph_phc_test_posthog')).toBeNull();
    expect(localStorage.getItem('__ph_opt_in_out_phc_test')).toBe('0');
    expect(localStorage.getItem('unrelated')).toBe('keep');
    expect(document.cookie).not.toContain('ph_phc_test_posthog');

    posthog.capture.mockClear();
    track('signup_completed');
    await flush();
    expect(posthog.capture).not.toHaveBeenCalled();
  });

  it('wipes leftover PostHog storage on a fresh page load without consent, without loading PostHog', async () => {
    localStorage.setItem('ph_phc_test_posthog', '{}');
    setConsent('rejected');
    syncAnalyticsConsent();
    await flush();
    expect(localStorage.getItem('ph_phc_test_posthog')).toBeNull();
    expect(posthog.init).not.toHaveBeenCalled();
  });

  it('opts back in (without a capture event) when consent returns', async () => {
    setConsent('all');
    track('signup_started');
    await flush();
    setConsent('rejected');
    syncAnalyticsConsent();
    setConsent('all');
    syncAnalyticsConsent();
    await flush();
    expect(posthog.opt_in_capturing).toHaveBeenCalledWith({ captureEventName: false });
    expect(posthog.init).toHaveBeenCalledTimes(1);
    track('signup_completed');
    expect(posthog.capture).toHaveBeenLastCalledWith('signup_completed', undefined);
  });
});

describe('analytics: identify', () => {
  it('does not identify without a salt', async () => {
    setConsent('all');
    await setAnalyticsUser('11111111-2222-3333-4444-555555555555');
    expect(posthog.identify).not.toHaveBeenCalled();
  });

  it('identifies with a salted SHA-256 hash, never the raw id', async () => {
    vi.stubEnv('NEXT_PUBLIC_ANALYTICS_HASH_SALT', 'pepper');
    setConsent('all');
    const userId = '11111111-2222-3333-4444-555555555555';
    await setAnalyticsUser(userId);
    expect(posthog.identify).toHaveBeenCalledTimes(1);
    const hashed = posthog.identify.mock.calls[0]![0] as string;
    expect(hashed).toMatch(/^[0-9a-f]{64}$/);
    expect(hashed).not.toContain(userId);

    await setAnalyticsUser(userId);
    expect(posthog.identify).toHaveBeenCalledTimes(1);

    posthog.reset.mockClear();
    await setAnalyticsUser(null);
    expect(posthog.reset).toHaveBeenCalledTimes(1);
  });

  it('does not identify without consent', async () => {
    vi.stubEnv('NEXT_PUBLIC_ANALYTICS_HASH_SALT', 'pepper');
    setConsent('necessary');
    await setAnalyticsUser('abc');
    expect(posthog.identify).not.toHaveBeenCalled();
  });
});
