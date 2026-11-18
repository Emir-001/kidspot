import * as Sentry from '@sentry/node';
import { UUID_PATTERN } from './logging';

type Env = Record<string, string | undefined>;

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

/** Duck-typed so 4xx HttpExceptions are recognised without importing Nest here. */
function httpStatusOf(error: unknown): number | undefined {
  const candidate = error as { getStatus?: () => unknown } | null;
  if (candidate && typeof candidate.getStatus === 'function') {
    const status = candidate.getStatus();
    return typeof status === 'number' ? status : undefined;
  }
  return undefined;
}

function scrubText(value: string | undefined): string | undefined {
  return value?.replace(EMAIL_PATTERN, '[email]');
}

/**
 * Last line of defence before an event leaves the process: drops 4xx errors,
 * request headers/cookies/body/query, breadcrumbs, e-mail-looking text, and
 * keeps only a UUID user id.
 */
export function scrubEvent(
  event: Sentry.ErrorEvent,
  hint?: Sentry.EventHint,
): Sentry.ErrorEvent | null {
  const status = httpStatusOf(hint?.originalException);
  if (status !== undefined && status < 500) return null;

  if (event.request) {
    const { method, url } = event.request;
    event.request = {
      ...(method ? { method } : {}),
      ...(url ? { url: url.split(/[?#]/)[0] } : {}),
    };
  }

  const userId = event.user?.id;
  event.user = typeof userId === 'string' && UUID_PATTERN.test(userId) ? { id: userId } : undefined;

  event.breadcrumbs = undefined;
  event.message = scrubText(event.message);
  for (const exception of event.exception?.values ?? []) {
    exception.value = scrubText(exception.value);
  }
  return event;
}

/** Sentry options from env, or null (Sentry stays off) when SENTRY_DSN is unset. */
export function sentryOptions(env: Env): Sentry.NodeOptions | null {
  const dsn = env.SENTRY_DSN?.trim();
  if (!dsn) return null;
  const rate = Number(env.SENTRY_TRACES_SAMPLE_RATE?.trim() || 0);
  return {
    dsn,
    environment: env.SENTRY_ENVIRONMENT?.trim() || env.NODE_ENV || 'development',
    tracesSampleRate: rate,
    // @sentry/node v11 replaced `sendDefaultPii` with `dataCollection` (its defaults collect
    // everything); this is the equivalent of sendDefaultPii:false and then some.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
    },
    beforeSend: scrubEvent,
    beforeBreadcrumb: () => null,
  };
}

/** Initialises Sentry only when SENTRY_DSN is set. Returns whether it is on. */
export function initSentry(env: Env): boolean {
  const options = sentryOptions(env);
  if (!options) return false;
  Sentry.init(options);
  return true;
}

export interface CaptureContext {
  requestId?: string;
  userId?: string;
  job?: string;
}

/** Reports a server-side failure (5xx / uncaught / cron). No-op when Sentry is not initialised. */
export function captureServerError(error: unknown, context: CaptureContext = {}): void {
  Sentry.withScope((scope) => {
    if (context.requestId) scope.setTag('requestId', context.requestId);
    if (context.job) scope.setTag('job', context.job);
    if (context.userId && UUID_PATTERN.test(context.userId)) scope.setUser({ id: context.userId });
    Sentry.captureException(error);
  });
}
