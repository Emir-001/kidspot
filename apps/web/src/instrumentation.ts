import type { Instrumentation } from 'next';
import { buildSentryOptions, sentryDsn } from '@/lib/sentry-options';

/** Server-side Sentry (Node.js and Edge runtimes). Off without `NEXT_PUBLIC_SENTRY_DSN`. */
export async function register() {
  if (!sentryDsn()) return;
  const Sentry = await import('@sentry/nextjs');
  Sentry.init(buildSentryOptions());
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!sentryDsn()) return;
  const Sentry = await import('@sentry/nextjs');
  Sentry.captureRequestError(...args);
};
