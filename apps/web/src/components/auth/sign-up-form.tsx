'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { syncProfile } from '@/lib/auth/complete';
import { withNext } from '@/lib/auth/next-path';
import {
  buildSyncBody,
  clearPendingSignUp,
  isOldEnough,
  passwordStrength,
  savePendingSignUp,
  validateSignUp,
  type SignUpErrors,
  type SignUpValues,
} from '@/lib/auth/signup';
import { mapAuthError, type AuthFormError } from '@/lib/auth/supabase-errors';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { describedBy, FieldError, focusFirstInvalid, Notice } from '../form-bits';
import { CheckEmail, UnderageNotice } from './auth-states';
import { ConsentFields } from './consent-fields';

const EMPTY: SignUpValues = {
  email: '',
  password: '',
  displayName: '',
  birthYear: '',
  acceptTerms: false,
  acceptPrivacy: false,
  marketingOptIn: false,
};

type Status =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'checkEmail'; email: string }
  | { kind: 'underage' }
  | { kind: 'error'; reason: AuthFormError };

const STRENGTH_BARS = { weak: 1, medium: 2, strong: 3 } as const;

export function SignUpForm({ locale, next }: { locale: Locale; next: string }) {
  const t = getDictionary(locale).auth;
  const r = routes(locale);
  const router = useRouter();
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<SignUpValues>(EMPTY);
  const [errors, setErrors] = useState<SignUpErrors>({});
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [showPassword, setShowPassword] = useState(false);

  const update = <K extends keyof SignUpValues>(key: K, value: SignUpValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key as keyof SignUpErrors]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const fail = (reason: AuthFormError) => {
    setStatus({ kind: 'error', reason });
    requestAnimationFrame(() => alertRef.current?.focus());
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status.kind === 'submitting') return;
    const nextErrors = validateSignUp(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }
    // Under 18: refuse before anything is sent or stored.
    if (!isOldEnough(Number(values.birthYear))) {
      setValues(EMPTY);
      setStatus({ kind: 'underage' });
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) return fail('server');
    setStatus({ kind: 'submitting' });

    const email = values.email.trim();
    const body = buildSyncBody(values, locale);
    savePendingSignUp(email, body);
    const emailRedirectTo = `${window.location.origin}${withNext(r.authCallback, next)}`;

    let result: Awaited<ReturnType<typeof supabase.auth.signUp>>;
    try {
      result = await supabase.auth.signUp({ email, password: values.password, options: { emailRedirectTo } });
    } catch (error) {
      clearPendingSignUp();
      return fail(mapAuthError(error));
    }
    if (result.error) {
      clearPendingSignUp();
      return fail(mapAuthError(result.error));
    }

    // Email confirmation off (or already confirmed): finish onboarding now.
    if (result.data.session) {
      const outcome = await syncProfile(body);
      if (outcome.kind === 'ready') {
        router.replace(next);
        router.refresh();
        return;
      }
      if (outcome.kind === 'ageRestricted') return setStatus({ kind: 'underage' });
      return fail(outcome.kind === 'error' && outcome.reason === 'rateLimited' ? 'rateLimited' : 'server');
    }
    setStatus({ kind: 'checkEmail', email });
  };

  if (status.kind === 'underage') return <UnderageNotice locale={locale} />;
  if (status.kind === 'checkEmail') {
    return (
      <CheckEmail
        locale={locale}
        email={status.email}
        title={t.checkEmailTitle}
        body={t.checkEmailBody(status.email)}
        resend={{ emailRedirectTo: `${window.location.origin}${withNext(r.authCallback, next)}` }}
      />
    );
  }

  const submitting = status.kind === 'submitting';
  const strength = values.password ? passwordStrength(values.password) : null;
  const f = (name: string) => `${id}-${name}`;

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
          value={values.email}
          onChange={(e) => update('email', e.target.value)}
          aria-invalid={errors.email ? true : undefined}
          aria-describedby={describedBy(errors.email && f('email-error'))}
        />
        {errors.email && <FieldError id={f('email-error')}>{t.errors[errors.email]}</FieldError>}
      </div>

      <div>
        <label htmlFor={f('password')} className="field-label">
          {t.passwordLabel}
        </label>
        <div className="relative">
          <input
            id={f('password')}
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={72}
            className="input pr-14"
            value={values.password}
            onChange={(e) => update('password', e.target.value)}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={describedBy(errors.password && f('password-error'), f('password-hint'), strength && f('strength'))}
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
        <p id={f('password-hint')} className="mt-1.5 text-sm text-ink-muted">
          {t.passwordHint}
        </p>
        {strength && (
          <div id={f('strength')} className="mt-2 flex items-center gap-3" aria-live="polite">
            <div className="flex flex-1 gap-1" aria-hidden="true">
              {[1, 2, 3].map((bar) => (
                <span
                  key={bar}
                  className={`h-1.5 flex-1 rounded-full ${
                    bar <= STRENGTH_BARS[strength]
                      ? strength === 'strong'
                        ? 'bg-success'
                        : strength === 'medium'
                          ? 'bg-star'
                          : 'bg-danger'
                      : 'bg-surface-muted'
                  }`}
                />
              ))}
            </div>
            <span className="text-sm font-medium">
              {t.strengthLabel}: {t.strength[strength]}
            </span>
          </div>
        )}
        {errors.password && <FieldError id={f('password-error')}>{t.errors[errors.password]}</FieldError>}
      </div>

      <ConsentFields
        idPrefix={id}
        locale={locale}
        values={values}
        errors={errors}
        onChange={(key, value) => update(key, value as SignUpValues[typeof key])}
      />

      <div className="flex flex-col gap-4 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-muted">
          {t.haveAccount}{' '}
          <Link href={withNext(r.signIn, next)} className="link font-medium">
            {t.signInLink}
          </Link>
        </p>
        <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={submitting}>
          {submitting && <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />}
          {submitting ? t.signingUp : t.signUpSubmit}
        </button>
      </div>
    </form>
  );
}
