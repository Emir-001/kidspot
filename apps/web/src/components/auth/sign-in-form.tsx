'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { completeAuth } from '@/lib/auth/complete';
import { withNext } from '@/lib/auth/next-path';
import { validateEmail } from '@/lib/auth/signup';
import { mapAuthError, syncFailure, type AuthFormError } from '@/lib/auth/supabase-errors';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { describedBy, FieldError, focusFirstInvalid, Notice } from '../form-bits';
import { CheckEmail, UnderageNotice } from './auth-states';
import { OAuthButtons } from './oauth-buttons';
import { OnboardingForm } from './onboarding-form';

type Method = 'password' | 'magic';
type Status =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'magicSent'; email: string }
  | { kind: 'onboarding' }
  | { kind: 'underage' }
  | { kind: 'error'; reason: AuthFormError };

export function SignInForm({ locale, next }: { locale: Locale; next: string }) {
  const t = getDictionary(locale).auth;
  const r = routes(locale);
  const router = useRouter();
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const [method, setMethod] = useState<Method>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: 'emailRequired' | 'emailInvalid'; password?: 'passwordRequired' }>({});
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const done = () => {
    router.replace(next);
    router.refresh();
  };

  const fail = (reason: AuthFormError) => {
    setStatus({ kind: 'error', reason });
    requestAnimationFrame(() => alertRef.current?.focus());
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status.kind === 'submitting') return;
    const emailError = validateEmail(email);
    const nextErrors = {
      ...(emailError ? { email: emailError } : {}),
      ...(method === 'password' && password === '' ? { password: 'passwordRequired' as const } : {}),
    };
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return fail('server');
    setStatus({ kind: 'submitting' });
    const address = email.trim();

    try {
      if (method === 'magic') {
        const { error } = await supabase.auth.signInWithOtp({
          email: address,
          options: {
            shouldCreateUser: false,
            emailRedirectTo: `${window.location.origin}${withNext(r.authCallback, next)}`,
          },
        });
        // Unknown addresses get the same answer as known ones (no account enumeration).
        const reason = error ? mapAuthError(error) : null;
        if (reason === 'rateLimited' || reason === 'network') return fail(reason);
        return setStatus({ kind: 'magicSent', email: address });
      }

      const { error } = await supabase.auth.signInWithPassword({ email: address, password });
      if (error) return fail(mapAuthError(error));
    } catch (error) {
      return fail(mapAuthError(error));
    }

    const outcome = await completeAuth();
    if (outcome.kind === 'ready') return done();
    if (outcome.kind === 'onboarding') return setStatus({ kind: 'onboarding' });
    if (outcome.kind === 'ageRestricted') return setStatus({ kind: 'underage' });
    if (outcome.kind === 'error') return fail(syncFailure(outcome.reason));
    fail('server');
  };

  if (status.kind === 'underage') return <UnderageNotice locale={locale} />;
  if (status.kind === 'onboarding') return <OnboardingForm locale={locale} onDone={done} />;
  if (status.kind === 'magicSent') {
    return (
      <CheckEmail
        locale={locale}
        email={status.email}
        title={t.magicSentTitle}
        body={t.magicSentBody(status.email)}
      />
    );
  }

  const submitting = status.kind === 'submitting';
  const f = (name: string) => `${id}-${name}`;

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="card space-y-5 p-5 sm:p-6" aria-busy={submitting}>
      <fieldset>
        <legend className="field-label">{t.methodLabel}</legend>
        <div className="flex flex-wrap gap-2">
          {(['password', 'magic'] as const).map((value) => (
            <label key={value} className="choice-chip">
              <input
                type="radio"
                name="method"
                value={value}
                className="sr-only"
                checked={method === value}
                onChange={() => {
                  setMethod(value);
                  setErrors({});
                  if (status.kind === 'error') setStatus({ kind: 'idle' });
                }}
              />
              {value === 'password' ? t.methodPassword : t.methodMagic}
            </label>
          ))}
        </div>
      </fieldset>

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
            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
          }}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={describedBy(errors.email && f('email-error'), method === 'magic' && f('magic-hint'))}
        />
        {errors.email && <FieldError id={f('email-error')}>{t.errors[errors.email]}</FieldError>}
      </div>

      {method === 'password' ? (
        <div>
          <label htmlFor={f('password')} className="field-label">
            {t.passwordLabel}
          </label>
          <div className="relative">
            <input
              id={f('password')}
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              className="input pr-14"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              }}
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={describedBy(errors.password && f('password-error'))}
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-ink-muted hover:text-ink"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? t.hidePassword : t.showPassword}
              aria-pressed={showPassword}
            >
              {showPassword ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
            </button>
          </div>
          {errors.password && <FieldError id={f('password-error')}>{t.errors.passwordRequired}</FieldError>}
          <p className="mt-2 text-sm">
            <Link href={r.forgotPassword} className="link font-medium">
              {t.forgotLink}
            </Link>
          </p>
        </div>
      ) : (
        <p id={f('magic-hint')} className="text-sm text-ink-muted">
          {t.magicHint}
        </p>
      )}

      <div className="flex flex-col gap-4 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-muted">
          {t.noAccount}{' '}
          <Link href={withNext(r.signUp, next)} className="link font-medium">
            {t.signUpLink}
          </Link>
        </p>
        <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={submitting}>
          {submitting && <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />}
          {submitting
            ? method === 'magic'
              ? t.sending
              : t.signingIn
            : method === 'magic'
              ? t.magicSubmit
              : t.signInSubmit}
        </button>
      </div>

      <OAuthButtons locale={locale} next={next} />
    </form>
  );
}
