import { buildSentryOptions, sentryDsn } from '@/lib/sentry-options';

/**
 * Browser-side Sentry (Next.js client instrumentation, runs before hydration).
 * Fully off without `NEXT_PUBLIC_SENTRY_DSN`: the env value is inlined at build
 * time, so the dynamic import below is removed and no SDK code ships.
 */
type RouterHook = typeof import('@sentry/nextjs').captureRouterTransitionStart;
let routerTransitionHook: RouterHook | undefined;

if (sentryDsn()) {
  void import('@sentry/nextjs').then((Sentry) => {
    Sentry.init(buildSentryOptions());
    routerTransitionHook = Sentry.captureRouterTransitionStart;
  });
}

export const onRouterTransitionStart: RouterHook = (...args) => routerTransitionHook?.(...args);
