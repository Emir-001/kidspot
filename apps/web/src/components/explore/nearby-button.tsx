'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CircleAlert, LoaderCircle, LocateFixed, X } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { track } from '@/lib/analytics';
import { formatDistance } from '@/lib/format';
import { NEARBY_RADIUS_METERS, roundCoordinate, type GeoPoint } from '@/lib/filters';

export type NearbyError = 'denied' | 'unavailable' | 'timeout' | 'unsupported' | 'insecure';

type Status = { kind: 'idle' } | { kind: 'locating' } | { kind: 'error'; error: NearbyError };

interface NearbyButtonProps {
  /** A location is part of the current search. */
  active: boolean;
  locale?: Locale;
  onLocate: (point: GeoPoint) => void;
  onClear: () => void;
  /** Injected in tests; defaults to `navigator.geolocation`. */
  geolocation?: Pick<Geolocation, 'getCurrentPosition'> | null;
}

function errorFromCode(code: number): NearbyError {
  if (code === 1) return 'denied';
  if (code === 3) return 'timeout';
  return 'unavailable';
}

/**
 * "Near me": asks the browser for the user's position once, on click, and
 * hands a rounded point to the explore search (5 km radius). Every failure
 * mode has its own plain-language message; nothing is stored.
 */
export function NearbyButton({ active, locale, onLocate, onClear, geolocation }: NearbyButtonProps) {
  const t = getDictionary(locale).nearby;
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const hintId = useId();
  // The button the user pressed disappears when the mode flips, so move focus
  // to its counterpart once the new URL has rendered.
  const pendingFocus = useRef(false);
  const locateRef = useRef<HTMLButtonElement>(null);
  const clearRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!pendingFocus.current) return;
    pendingFocus.current = false;
    (active ? clearRef : locateRef).current?.focus();
  }, [active]);

  const locate = () => {
    if (status.kind === 'locating') return;
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      track('near_me_used', { result: 'insecure' });
      setStatus({ kind: 'error', error: 'insecure' });
      return;
    }
    const geo =
      geolocation === undefined ? (typeof navigator !== 'undefined' ? navigator.geolocation : null) : geolocation;
    if (!geo) {
      track('near_me_used', { result: 'unsupported' });
      setStatus({ kind: 'error', error: 'unsupported' });
      return;
    }
    setStatus({ kind: 'locating' });
    geo.getCurrentPosition(
      (position) => {
        track('near_me_used', { result: 'granted' });
        setStatus({ kind: 'idle' });
        pendingFocus.current = true;
        onLocate({
          lat: roundCoordinate(position.coords.latitude),
          lng: roundCoordinate(position.coords.longitude),
        });
      },
      (error) => {
        const reason = errorFromCode(error.code);
        track('near_me_used', { result: reason });
        setStatus({ kind: 'error', error: reason });
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  };

  if (active) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary-soft px-4 py-2">
        <p className="flex items-center gap-2 text-sm font-medium">
          <LocateFixed className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          {t.active(formatDistance(NEARBY_RADIUS_METERS, locale))}
        </p>
        <button
          ref={clearRef}
          type="button"
          className="btn btn-ghost min-h-10 px-3 py-1.5 text-sm"
          onClick={() => {
            pendingFocus.current = true;
            onClear();
          }}
        >
          <X className="h-4 w-4" aria-hidden="true" />
          {t.clear}
        </button>
      </div>
    );
  }

  const locating = status.kind === 'locating';
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          ref={locateRef}
          type="button"
          className="btn btn-secondary"
          onClick={locate}
          disabled={locating}
          aria-describedby={hintId}
        >
          {locating ? (
            <LoaderCircle className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
          ) : (
            <LocateFixed className="h-4 w-4 text-primary" aria-hidden="true" />
          )}
          {locating ? t.locating : t.button}
        </button>
        {/* Phones: still the button's description, just not taking a line above the results. */}
        <p id={hintId} className="text-sm text-ink-muted max-md:sr-only">
          {t.hint}
        </p>
      </div>
      {status.kind === 'error' && (
        <p
          role="alert"
          className="mt-2 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.errors[status.error]}</span>
        </p>
      )}
    </div>
  );
}
