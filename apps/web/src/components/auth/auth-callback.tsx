'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import type { EmailOtpType } from '@supabase/supabase-js';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { completeAuth } from '@/lib/auth/complete';
import { safeNextPath } from '@/lib/auth/next-path';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { AuthComingSoon, UnderageNotice } from './auth-states';
import { OnboardingForm } from './onboarding-form';

type Status = 'working' | 'done' | 'onboarding' | 'underage' | 'error' | 'recoveryError';

/**
 * Return point of the email-confirmation, magic and password-recovery links.
 * The browser client exchanges the PKCE `?code=` itself while initialising;
 * this page then runs the profile sync (or the onboarding form) and redirects
 * to `?next=`. A recovery return (`type=recovery`, or `next` pointing at the
 * reset page) skips the profile sync and goes straight to the reset page: the
 * user only needs the recovery session to choose a new password.
 */
export function AuthCallback({ locale }: { locale: Locale }) {
  const t = getDictionary(locale).auth;
  const r = routes(locale);
  const router = useRouter();
  const started = useRef(false);
  const [status, setStatus] = useState<Status>('working');
  const nextRef = useRef<string>(r.account);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const requested = safeNextPath(params.get('next'), r.account);
    const isRecovery =
      params.get('type') === 'recovery' ||
      hash.get('type') === 'recovery' ||
      requested.split(/[?#]/)[0] === r.resetPassword;
    const target = isRecovery ? r.resetPassword : requested;
    nextRef.current = target;
    const failure: Status = isRecovery ? 'recoveryError' : 'error';

    (async () => {
      if (params.get('error') || hash.get('error')) return setStatus(failure);
      try {
        let { data } = await supabase.auth.getSession();
        if (!data.session) {
          const code = params.get('code');
          const tokenHash = params.get('token_hash');
          const type = params.get('type') as EmailOtpType | null;
          if (code) {
            await supabase.auth.exchangeCodeForSession(code);
          } else if (tokenHash && type) {
            await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
          }
          ({ data } = await supabase.auth.getSession());
        }
        if (!data.session) return setStatus(failure);
      } catch {
        return setStatus(failure);
      }

      if (isRecovery) {
        setStatus('done');
        router.replace(target);
        router.refresh();
        return;
      }

      const outcome = await completeAuth();
      if (outcome.kind === 'ready') {
        setStatus('done');
        router.replace(target);
        router.refresh();
      } else if (outcome.kind === 'onboarding') setStatus('onboarding');
      else if (outcome.kind === 'ageRestricted') setStatus('underage');
      else setStatus('error');
    })();
  }, [r.account, r.resetPassword, router]);

  if (!isSupabaseConfigured) return <AuthComingSoon locale={locale} />;
  if (status === 'underage') return <UnderageNotice locale={locale} />;
  if (status === 'onboarding') {
    return (
      <OnboardingForm
        locale={locale}
        onDone={() => {
          router.replace(nextRef.current);
          router.refresh();
        }}
      />
    );
  }
  if (status === 'recoveryError') {
    return (
      <div role="alert" className="card p-6 sm:p-8">
        <CircleAlert className="h-8 w-8 text-danger" aria-hidden="true" />
        <h2 className="mt-4 text-xl font-semibold">{t.resetExpiredTitle}</h2>
        <p className="mt-2 text-ink-muted">{t.resetExpiredBody}</p>
        <Link href={r.forgotPassword} className="btn btn-primary mt-6">
          {t.resetExpiredCta}
        </Link>
      </div>
    );
  }
  if (status === 'error') {
    return (
      <div role="alert" className="card p-6 sm:p-8">
        <CircleAlert className="h-8 w-8 text-danger" aria-hidden="true" />
        <h2 className="mt-4 text-xl font-semibold">{t.callbackErrorTitle}</h2>
        <p className="mt-2 text-ink-muted">{t.callbackErrorBody}</p>
        <Link href={r.signIn} className="btn btn-primary mt-6">
          {t.signInLink}
        </Link>
      </div>
    );
  }
  return (
    <div role="status" className="card flex items-center gap-3 p-6 sm:p-8">
      <LoaderCircle className="h-6 w-6 shrink-0 text-primary motion-safe:animate-spin" aria-hidden="true" />
      <p className="font-medium">{status === 'done' ? t.callbackDone : t.callbackWorking}</p>
    </div>
  );
}
