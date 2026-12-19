'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { AccountApiError, accountApi } from '@/lib/account-api';
import { withNext } from '@/lib/auth/next-path';
import { buildCreateBody, classifyVenueError, emptyVenueValues, type VenueFormValues, type VenueSubmitError } from '@/lib/venue-form';
import { Notice } from '../form-bits';
import { AuthComingSoon } from '../auth/auth-states';
import { OnboardingForm } from '../auth/onboarding-form';
import { useAuth } from '../auth/use-auth';
import { VenueForm } from './venue-form';

type Gate = { kind: 'loading' } | { kind: 'onboarding' } | { kind: 'ready' } | { kind: 'error' };

/** Account page URL that shows the "submitted, waiting for approval" notice. */
export function accountNoticeUrl(locale: Locale, notice: 'submitted' | 'saved'): string {
  return `${routes(locale).account}?venue=${notice}`;
}

export function AddVenueView({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const v = t.venueEditor;
  const r = routes(locale);
  const router = useRouter();
  const pathname = usePathname();
  const auth = useAuth();
  const [gate, setGate] = useState<Gate>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<VenueSubmitError | null>(null);
  // State updates are async; the ref blocks a second submit in the same tick.
  const sendingRef = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);

  const checkProfile = useCallback(async () => {
    setGate({ kind: 'loading' });
    try {
      const me = await accountApi.me();
      setGate(me.onboarded === false ? { kind: 'onboarding' } : { kind: 'ready' });
    } catch (e) {
      const kind = e instanceof AccountApiError ? e.kind : 'server';
      setGate(kind === 'profileIncomplete' || kind === 'notFound' ? { kind: 'onboarding' } : { kind: 'error' });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch once signed in
    if (auth.status === 'signedIn') void checkProfile();
    if (auth.status === 'signedOut') router.replace(withNext(r.signIn, pathname ?? r.addVenue));
  }, [auth.status, checkProfile, router, r.signIn, r.addVenue, pathname]);

  const submit = async (values: VenueFormValues) => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await accountApi.createVenue(buildCreateBody(values));
    } catch (e) {
      sendingRef.current = false;
      setBusy(false);
      const kind = classifyVenueError(e);
      if (kind === 'profileIncomplete') return setGate({ kind: 'onboarding' });
      setError(kind);
      requestAnimationFrame(() => errorRef.current?.focus());
      return;
    }
    // Replace, not push: Back must not return to a form that would submit again.
    // Stays busy until the account page takes over.
    router.replace(accountNoticeUrl(locale, 'submitted'));
  };

  if (auth.status === 'unavailable') return <AuthComingSoon locale={locale} />;
  if (gate.kind === 'onboarding') {
    return (
      <div className="space-y-4">
        <Notice tone="info">{v.onboardingFirst}</Notice>
        <OnboardingForm locale={locale} onDone={() => setGate({ kind: 'ready' })} />
      </div>
    );
  }
  if (auth.status !== 'signedIn' || gate.kind === 'loading') {
    return (
      <div role="status" aria-label={t.common.loading} className="space-y-4">
        <div className="skeleton h-72" />
        <div className="skeleton h-80" />
      </div>
    );
  }
  if (gate.kind === 'error') {
    return (
      <Notice tone="error" title={t.account.loadError}>
        <button type="button" className="btn btn-secondary mt-3" onClick={() => void checkProfile()}>
          {t.common.retry}
        </button>
      </Notice>
    );
  }

  return (
    <VenueForm
      locale={locale}
      mode="create"
      initial={emptyVenueValues()}
      busy={busy}
      cancelHref={r.account}
      onSubmit={(values) => void submit(values)}
      message={
        error && (
          <Notice tone="error" focusRef={errorRef}>
            {v.submitErrors[error]}
          </Notice>
        )
      }
    />
  );
}
