'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { changePassword, validateNewPassword, type NewPasswordErrors, type NewPasswordValues } from '@/lib/auth/password';
import type { AuthFormError } from '@/lib/auth/supabase-errors';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { focusFirstInvalid, Notice } from '../form-bits';
import { NewPasswordFields } from './new-password-fields';

type Status =
  | { kind: 'checking' }
  | { kind: 'ready' }
  | { kind: 'expired' }
  | { kind: 'submitting' }
  | { kind: 'error'; reason: AuthFormError };

/** Query flag `/hesap` reads to show "password updated". */
export const PASSWORD_UPDATED_PARAM = 'password=updated';

/**
 * Landing page of the recovery email (via /auth/callback): the recovery
 * session lets the user pick a new password. Without a session the link was
 * expired or already used, so the user is sent back to request a new one.
 */
export function ResetPasswordForm({ locale }: { locale: Locale }) {
  const t = getDictionary(locale).auth;
  const r = routes(locale);
  const router = useRouter();
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<NewPasswordValues>({ password: '', confirm: '' });
  const [errors, setErrors] = useState<NewPasswordErrors>({});
  const [status, setStatus] = useState<Status>({ kind: 'checking' });

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    let active = true;
    supabase.auth
      .getSession()
      .then(({ data }) => active && setStatus({ kind: data.session ? 'ready' : 'expired' }))
      .catch(() => active && setStatus({ kind: 'expired' }));
    return () => {
      active = false;
    };
  }, []);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status.kind === 'submitting') return;
    const nextErrors = validateNewPassword(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return focusFirstInvalid(formRef.current);

    setStatus({ kind: 'submitting' });
    const outcome = await changePassword(values.password);
    if (outcome.kind === 'ok') {
      router.replace(`${r.account}?${PASSWORD_UPDATED_PARAM}`);
      router.refresh();
      return;
    }
    if (outcome.kind === 'expired') return setStatus({ kind: 'expired' });
    setStatus({ kind: 'error', reason: outcome.reason });
    requestAnimationFrame(() => alertRef.current?.focus());
  };

  if (status.kind === 'checking') {
    return (
      <div role="status" className="card flex items-center gap-3 p-6 sm:p-8">
        <LoaderCircle className="h-6 w-6 shrink-0 text-primary motion-safe:animate-spin" aria-hidden="true" />
        <p className="font-medium">{t.resetChecking}</p>
      </div>
    );
  }

  if (status.kind === 'expired') {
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

  const submitting = status.kind === 'submitting';
  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="card space-y-5 p-5 sm:p-6" aria-busy={submitting}>
      {status.kind === 'error' && (
        <Notice tone="error" focusRef={alertRef}>
          {t.errors[status.reason]}
        </Notice>
      )}
      <NewPasswordFields
        idPrefix={id}
        locale={locale}
        values={values}
        errors={errors}
        onChange={(key, value) => {
          setValues((prev) => ({ ...prev, [key]: value }));
          if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
        }}
      />
      <div className="flex justify-end pt-1">
        <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={submitting}>
          {submitting && <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />}
          {submitting ? t.resetting : t.resetSubmit}
        </button>
      </div>
    </form>
  );
}
