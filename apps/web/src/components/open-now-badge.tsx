'use client';

import { useSyncExternalStore } from 'react';
import { getDictionary, type Locale } from '@/i18n';
import { isOpenAt } from '@/lib/opening-hours';
import type { OpeningHours } from '@/lib/types';

function subscribeMinute(callback: () => void) {
  const timer = window.setInterval(callback, 60_000);
  return () => window.clearInterval(timer);
}

/**
 * Live open/closed status computed in the browser, so statically generated
 * pages never show a stale value. Renders nothing during SSR.
 */
export function OpenNowBadge({ hours, locale }: { hours: OpeningHours[]; locale?: Locale }) {
  const t = getDictionary(locale).venue;
  const open = useSyncExternalStore(
    subscribeMinute,
    () => isOpenAt(hours, new Date()),
    () => null,
  );
  if (open === null) return null;
  return (
    <span
      className={`chip border ${open ? 'border-success/30 bg-success-soft text-success' : 'border-line bg-surface text-ink-muted'}`}
    >
      <span className={`h-2 w-2 rounded-full ${open ? 'bg-success' : 'bg-ink-muted'}`} aria-hidden="true" />
      {open ? t.openNow : t.closedNow}
    </span>
  );
}
