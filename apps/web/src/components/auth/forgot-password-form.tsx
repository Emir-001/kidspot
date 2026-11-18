'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { LoaderCircle, MailCheck } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { withNext } from '@/lib/auth/next-path';
import { validateEmail } from '@/lib/auth/signup';
import { mapAuthError, type AuthFormError } from '@/lib/auth/supabase-errors';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { describedBy, FieldError, focusFirstInvalid, Notice } from '../form-bits';

/** Seconds before another reset email can be requested from this page. */
export const RESEND_COOLDOWN_SECONDS = 60;

type Status =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'sent'; email: string; again: boolean }
  | { kind: 'error'; reason: AuthFormError };

/**
 * Asks Supabase for a recovery email. Unknown addresses get exactly the same
 * answer as known ones (no account enumeration); only rate limits and network
 * failures are reported. A 60 s client-side lock discourages hammering.
 */
export function ForgotPasswordForm({ locale }: { locale: Locale }) {
  const t = getDictionary(locale).auth;
  const r = routes(locale);
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<'emailRequired' | 'emailInvalid' | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(0);

  useEffect(() => {
    if (lockedUntil === 0) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= lockedUntil) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
  }, [lockedUntil]);

  const remaining = Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  const locked = remaining > 0;

  const request = async (address: string, again: boolean) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return setStatus({ kind: 'error', reason: 'server' });
    setStatus({ kind: 'submitting' });
    let reason: AuthFormError | null = null;
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: `${window.location.origin}${withNext(r.authCallback, r.resetPassword)}`,
      });
      reason = error ? mapAuthError(error) : null;
    } catch (error) {
      reason = mapAuthError(error);
    }
    if (reason === 'rateLimited' || reason === 'network') {
      setStatus({ kind: 'error', reason });
      return requestAnimationFrame(() => alertRef.current?.focus());
    }
    const start = Date.now();
    setNow(start);
    setLockedUntil(start + RESEND_COOLDOWN_SECONDS * 1000);
    setStatus({ kind: 'sent', email: address, again });
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status.kind === 'submitting' || locked) return;
    const problem = validateEmail(email);
    setEmailError(problem);
    if (problem) return focusFirstInvalid(formRef.current);
    void request(email.trim(), false);
  };

  const submitting = status.kind === 'submitting';
  const f = (name: string) => `${id}-${name}`;

  if (status.kind === 'sent') {
    return (
      <div className="card p-6 sm:p-8">
        <div tabIndex={-1} role="status" ref={(node) => node?.focus()} className="focus:outline-none">
          <MailCheck className="h-8 w-8 text-primary" aria-hidden="true" />
          <h2 className="mt-4 text-xl font-semibold">{t.forgotSentTitle}</h2>
          <p className="mt-2">{t.forgotSentBody(status.email)}</p>
          <p className="mt-2 text-sm text-ink-muted">{t.checkEmailSpam}</p>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-secondary" disabled={locked} onClick={() => void request(status.email, true)}>
            {locked ? t.forgotWait(remaining) : t.forgotResend}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setStatus({ kind: 'idle' })}>
            {t.forgotOtherEmail}
          </button>
        </div>
        <p aria-live="polite" className="mt-3 text-sm text-ink-muted">
          {status.again ? t.forgotResent : ''}
        </p>
        <Link href={r.signIn} className="link mt-4 inline-block font-medium">
          {t.backToSignIn}
        </Link>
      </div>
    );
  }

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="card space-y-5 p-5 sm:p-6" aria-busy={submitting}>
      {status.kind === 'error' && (
        <Notice tone="error" focusRef={alertRef}>
          {t.errors[status.reason]}
        </Notice>
      )}
      <div>
        <label htmlFor={f('email')} className="field-label">
          {t.emailLabel}
        </label>
        <input
          id={f('email')}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          spellCheck={false}
          maxLength={254}
          required
          className="input"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (emailError) setEmailError(null);
          }}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={describedBy(emailError && f('email-error'))}
        />
        {emailError && <FieldError id={f('email-error')}>{t.errors[emailError]}</FieldError>}
      </div>
      <div className="flex flex-col gap-4 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <Link href={r.signIn} className="link text-sm font-medium">
          {t.backToSignIn}
        </Link>
        <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={submitting || locked}>
          {submitting && <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />}
          {submitting ? t.sending : locked ? t.forgotWait(remaining) : t.forgotSubmit}
        </button>
      </div>
    </form>
  );
}
