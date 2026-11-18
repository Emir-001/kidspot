import type * as Sentry from '@sentry/nextjs';
import { scrubData, scrubUrl } from './privacy-scrub';

/**
 * Error tracking configuration. Everything here is inert unless
 * `NEXT_PUBLIC_SENTRY_DSN` is set; callers must check `sentryDsn()` first.
 *
 * Privacy: no default PII, no session replay, no user object, request
 * headers/cookies/bodies removed, URLs scrubbed, input and console breadcrumbs
 * dropped. The SDK sets no cookies and writes nothing to storage, so it does
 * not need cookie consent (legitimate interest; see the privacy policy).
 */

type SentryOptions = NonNullable<Parameters<typeof Sentry.init>[0]>;

export const DEFAULT_TRACES_SAMPLE_RATE = 0.1;

export function sentryDsn(): string {
  return (process.env.NEXT_PUBLIC_SENTRY_DSN ?? '').trim();
}

export function tracesSampleRate(raw: string | undefined = process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE): number {
  const value = raw?.trim() ? Number(raw) : DEFAULT_TRACES_SAMPLE_RATE;
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : DEFAULT_TRACES_SAMPLE_RATE;
}

type SentryEvent = Parameters<NonNullable<SentryOptions['beforeSend']>>[0];
type SentryTransaction = Parameters<NonNullable<SentryOptions['beforeSendTransaction']>>[0];
type SentryBreadcrumb = NonNullable<ReturnType<NonNullable<SentryOptions['beforeBreadcrumb']>>>;

/** `beforeSend` / `beforeSendTransaction`: strips everything that could identify a person. */
export function scrubSentryEvent<E extends SentryEvent | SentryTransaction>(event: E): E {
  const request = event.request;
  if (request) {
    if (request.url) request.url = scrubUrl(request.url);
    delete request.headers;
    delete request.cookies;
    delete request.data;
    delete request.query_string;
    delete request.env;
  }
  delete event.user;
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.flatMap((crumb) => {
      const clean = scrubBreadcrumb(crumb);
      return clean ? [clean] : [];
    });
  }
  const trace = event.contexts?.trace;
  if (trace?.data) trace.data = scrubData(trace.data);
  if ('spans' in event && event.spans) {
    for (const span of event.spans) {
      if (span.description) {
        span.description = span.description.replace(/(https?:\/\/\S+|\/\S*\?\S*)/, (url) => scrubUrl(url));
      }
      if (span.data) span.data = scrubData(span.data);
    }
  }
  if (event.transaction?.includes('?')) event.transaction = scrubUrl(event.transaction);
  return event;
}

/** `beforeBreadcrumb`: no input values, no console output; URLs scrubbed. */
export function scrubBreadcrumb(crumb: SentryBreadcrumb): SentryBreadcrumb | null {
  if (crumb.category === 'console' || crumb.category === 'ui.input') return null;
  if (crumb.data) crumb.data = scrubData(crumb.data);
  if (crumb.message && /^(https?:\/\/|\/)\S*\?/.test(crumb.message)) crumb.message = scrubUrl(crumb.message);
  return crumb;
}

export function buildSentryOptions(): SentryOptions {
  return {
    dsn: sentryDsn(),
    environment:
      process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'production',
    // @sentry/nextjs v11 replaced `sendDefaultPii` with `dataCollection`: everything personal is off.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
    },
    tracesSampleRate: tracesSampleRate(),
    // v11 streams spans by default and then ignores `beforeSendTransaction`; keep whole transactions so they get scrubbed.
    traceLifecycle: 'static',
    beforeSend: scrubSentryEvent,
    beforeSendTransaction: scrubSentryEvent,
    beforeBreadcrumb: scrubBreadcrumb,
  };
}
