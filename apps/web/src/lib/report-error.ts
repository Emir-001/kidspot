import { sentryDsn } from './sentry-options';

/**
 * Sends a caught render error to Sentry. Without `NEXT_PUBLIC_SENTRY_DSN` the
 * branch is dead code: the SDK is neither bundled into the page nor loaded.
 * Error tracking is cookieless and PII-free, so it ignores cookie consent.
 */
export function reportError(error: unknown): void {
  if (!sentryDsn()) return;
  void import('@sentry/nextjs').then((Sentry) => Sentry.captureException(error)).catch(() => {});
}
