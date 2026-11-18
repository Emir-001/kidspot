import type { PostHog } from 'posthog-js';
import { readConsent } from './cookie-consent';
import { scrubProperties } from './privacy-scrub';

/**
 * Product analytics (PostHog, EU cloud by default).
 *
 * Opt-in only: nothing is loaded, initialised or sent unless
 * `NEXT_PUBLIC_POSTHOG_KEY` is set AND the visitor chose "Accept all" in the
 * cookie banner. Withdrawing consent opts out and wipes PostHog's local data.
 * Events carry categories only (city slug, venue type, locale ...), never PII.
 */

export const DEFAULT_POSTHOG_HOST = 'https://eu.i.posthog.com';

export function posthogKey(): string {
  return (process.env.NEXT_PUBLIC_POSTHOG_KEY ?? '').trim();
}

export function posthogHost(): string {
  return (process.env.NEXT_PUBLIC_POSTHOG_HOST ?? '').trim() || DEFAULT_POSTHOG_HOST;
}

export function analyticsEnabled(): boolean {
  return posthogKey() !== '';
}

/** Every event and its (PII-free) properties. */
export interface AnalyticsEvents {
  $pageview: undefined;
  search_submitted: { city: string; type: string };
  explore_filters_changed: { filters: string[] };
  near_me_used: { result: string };
  venue_viewed: { venueType: string; city: string };
  waitlist_submitted: { result: 'success' | 'duplicate' | 'error'; hasCity: boolean };
  signup_started: undefined;
  signup_completed: undefined;
  signup_underage: undefined;
  review_submitted: { status: 'published' | 'pending'; photoCount: number };
  oauth_clicked: { provider: string };
}

let client: PostHog | null = null;
let loading: Promise<PostHog | null> | null = null;
/** True between a consent withdrawal and the next opt-in. */
let optedOut = false;
let identifiedHash: string | null = null;

const consented = () => analyticsEnabled() && readConsent() === 'all';

function load(): Promise<PostHog | null> {
  if (client) return Promise.resolve(client);
  loading ??= import('posthog-js')
    .then(({ default: posthog }) => {
      // Consent may have been withdrawn while the chunk was downloading.
      if (!consented()) return null;
      posthog.init(posthogKey(), {
        api_host: posthogHost(),
        // Only the explicit events below; nothing is captured implicitly.
        autocapture: false,
        capture_pageview: false,
        capture_pageleave: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        capture_exceptions: false,
        capture_performance: false,
        // No profiles for anonymous visitors; no replay, surveys or remote config.
        person_profiles: 'identified_only',
        disable_session_recording: true,
        disable_surveys: true,
        disable_conversations: true,
        disable_product_tours: true,
        disable_web_experiments: true,
        advanced_disable_flags: true,
        advanced_disable_toolbar_metrics: true,
        // No extra scripts from PostHog's asset host: CSP only needs connect-src.
        disable_external_dependency_loading: true,
        save_campaign_params: false,
        respect_dnt: true,
        persistence: 'localStorage',
        sanitize_properties: (properties) => scrubProperties(properties),
      });
      client = posthog;
      return posthog;
    })
    .catch(() => null)
    .then((posthog) => {
      if (!posthog) loading = null;
      return posthog;
    });
  return loading;
}

/** The ready client, or null when analytics is off / not consented. Re-opts-in after a withdrawal. */
async function ready(): Promise<PostHog | null> {
  if (!consented()) return null;
  const posthog = await load();
  if (!posthog || !consented()) return null;
  if (optedOut) {
    // No `reset()` after this call: it would silently stop capturing again.
    posthog.opt_in_capturing({ captureEventName: false });
    optedOut = false;
  }
  return posthog;
}

/** Removes PostHog's persisted state (`ph_*` storage keys and cookies), keeping its opt-out flag. */
function clearPosthogStorage(): void {
  if (typeof window === 'undefined') return;
  for (const storage of [window.localStorage, window.sessionStorage]) {
    try {
      for (const key of Object.keys(storage)) {
        if (key.startsWith('ph_')) storage.removeItem(key);
      }
    } catch {
      // Storage blocked: nothing was written either.
    }
  }
  for (const part of document.cookie.split(';')) {
    const name = part.split('=')[0]?.trim();
    if (name?.startsWith('ph_')) document.cookie = `${name}=; Max-Age=0; Path=/`;
  }
}

/** Opt out, reset the identity and wipe everything PostHog stored in this browser. */
export function stopAnalytics(): void {
  if (!analyticsEnabled()) return;
  if (client && !optedOut) {
    client.opt_out_capturing();
    client.reset();
    optedOut = true;
  }
  identifiedHash = null;
  clearPosthogStorage();
}

/**
 * Aligns PostHog with the current cookie consent. Call on mount and whenever
 * the consent changes. `all` starts it (dynamic import), anything else stops it.
 */
export function syncAnalyticsConsent(): void {
  if (!analyticsEnabled()) return;
  if (readConsent() === 'all') void ready();
  else stopAnalytics();
}

/** Captures an event. No-op without a PostHog key or "Accept all" consent. */
export function track<E extends keyof AnalyticsEvents>(event: E, props?: AnalyticsEvents[E]): void {
  if (!consented()) return;
  if (client && !optedOut) {
    client.capture(event, props);
    return;
  }
  void ready().then((posthog) => posthog?.capture(event, props));
}

/** Manual `$pageview` for App Router navigations (the current URL is read from the browser). */
export function trackPageview(): void {
  track('$pageview');
}

async function sha256Hex(value: string): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Links events of a signed-in user via a salted SHA-256 hash of the Supabase
 * user id (never the id or the e-mail). Needs `NEXT_PUBLIC_ANALYTICS_HASH_SALT`;
 * without it the user stays anonymous. `null` = signed out: the identity is reset.
 */
export async function setAnalyticsUser(userId: string | null): Promise<void> {
  if (!consented()) return;
  if (userId === null) {
    if (identifiedHash && client && !optedOut) client.reset();
    identifiedHash = null;
    return;
  }
  const salt = (process.env.NEXT_PUBLIC_ANALYTICS_HASH_SALT ?? '').trim();
  if (!salt) return;
  const hash = await sha256Hex(`${salt}:${userId}`);
  if (!hash || hash === identifiedHash) return;
  const posthog = await ready();
  if (!posthog) return;
  posthog.identify(hash);
  identifiedHash = hash;
}

/** Test hook: forget module state between tests. */
export function resetAnalyticsForTests(): void {
  client = null;
  loading = null;
  optedOut = false;
  identifiedHash = null;
}
