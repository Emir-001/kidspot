'use client';

import { usePathname } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { analyticsEnabled, setAnalyticsUser, syncAnalyticsConsent, track, trackPageview } from '@/lib/analytics';
import { readConsent, subscribeConsent } from '@/lib/cookie-consent';
import { useAuth } from './auth/use-auth';

const getServerConsent = () => null;

function AnalyticsRuntime() {
  const consent = useSyncExternalStore(subscribeConsent, readConsent, getServerConsent);
  const pathname = usePathname();
  const auth = useAuth();
  const userId = auth.status === 'signedIn' ? auth.user.id : auth.status === 'signedOut' ? null : undefined;

  // Start on "Accept all"; opt out and wipe local data on anything else.
  useEffect(() => {
    syncAnalyticsConsent();
  }, [consent]);

  // App Router navigations do not reload the page: send `$pageview` manually.
  useEffect(() => {
    if (consent === 'all') trackPageview();
  }, [pathname, consent]);

  useEffect(() => {
    if (consent === 'all' && userId !== undefined) void setAnalyticsUser(userId);
  }, [consent, userId]);

  return null;
}

/**
 * Mounts product analytics. Renders nothing; without `NEXT_PUBLIC_POSTHOG_KEY`
 * it does not even mount the runtime (no auth subscription, no listeners).
 */
export function AnalyticsProvider() {
  return analyticsEnabled() ? <AnalyticsRuntime /> : null;
}

/** Fires `venue_viewed` once per venue page view (no-op without consent). */
export function VenueViewTracker({ venueType, city }: { venueType: string; city: string }) {
  useEffect(() => {
    track('venue_viewed', { venueType, city });
  }, [venueType, city]);
  return null;
}
