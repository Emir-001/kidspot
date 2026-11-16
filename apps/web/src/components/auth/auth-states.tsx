'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, HeartHandshake, MailCheck, Sparkles } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';

/** Moves focus to a freshly shown state panel so screen readers announce it. */
function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return ref;
}

/** Under-18 refusal: clear, kind, no data kept. */
export function UnderageNotice({ locale }: { locale: Locale }) {
  const t = getDictionary(locale).auth;
  const ref = useFocusOnMount<HTMLDivElement>();
  return (
    <div ref={ref} tabIndex={-1} role="alert" className="card p-6 focus:outline-none sm:p-8">
      <HeartHandshake className="h-8 w-8 text-primary" aria-hidden="true" />
      <h2 className="mt-4 text-xl font-semibold">{t.underageTitle}</h2>
      <p className="mt-2 text-ink-muted">{t.underageBody}</p>
      <Link href={routes(locale).explore} className="btn btn-primary mt-6">
        {t.underageCta}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
}

/** Supabase env vars are missing: accounts are not open yet. */
export function AuthComingSoon({ locale }: { locale: Locale }) {
  const t = getDictionary(locale).auth;
  return (
    <div className="card p-6 sm:p-8">
      <Sparkles className="h-7 w-7 text-primary" aria-hidden="true" />
      <h2 className="mt-4 text-xl font-semibold">{t.comingSoonTitle}</h2>
      <p className="mt-2 text-ink-muted">{t.comingSoonBody}</p>
      <Link href={routes(locale).earlyAccessSection} className="btn btn-primary mt-6">
        {t.comingSoonCta}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  );
}

/** "Check your email" after sign-up or a magic-link request, with a resend button. */
export function CheckEmail({
  locale,
  email,
  title,
  body,
  resend,
}: {
  locale: Locale;
  email: string;
  title: string;
  body: string;
  /** Sign-up confirmations can be resent; omit for magic links. */
  resend?: { emailRedirectTo: string };
}) {
  const t = getDictionary(locale).auth;
  const ref = useFocusOnMount<HTMLDivElement>();
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  const onResend = async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !resend) return;
    setState('sending');
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: resend.emailRedirectTo },
    });
    setState(error ? 'error' : 'sent');
  };

  return (
    <div ref={ref} tabIndex={-1} role="status" className="card p-6 focus:outline-none sm:p-8">
      <MailCheck className="h-8 w-8 text-primary" aria-hidden="true" />
      <h2 className="mt-4 text-xl font-semibold">{title}</h2>
      <p className="mt-2">{body}</p>
      <p className="mt-2 text-sm text-ink-muted">{t.checkEmailSpam}</p>
      {resend && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onResend}
            disabled={state === 'sending' || state === 'sent'}
          >
            {state === 'sending' ? t.sending : t.resend}
          </button>
          <p aria-live="polite" className="text-sm text-ink-muted">
            {state === 'sent' ? t.resent : state === 'error' ? t.errors.rateLimited : ''}
          </p>
        </div>
      )}
    </div>
  );
}
