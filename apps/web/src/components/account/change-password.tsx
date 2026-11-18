'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { LoaderCircle } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { changePassword, validateNewPassword, type NewPasswordErrors, type NewPasswordValues } from '@/lib/auth/password';
import type { AuthFormError } from '@/lib/auth/supabase-errors';
import { NewPasswordFields } from '../auth/new-password-fields';
import { focusFirstInvalid, Notice } from '../form-bits';

const EMPTY: NewPasswordValues = { password: '', confirm: '' };

/**
 * "Change password" for a signed-in user. Supabase does not ask for the
 * current password for `updateUser({ password })` (`secure_password_change`
 * is off), so only the new one is typed twice; other devices get signed out.
 */
export function ChangePasswordSection({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const a = t.account;
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState<NewPasswordValues>(EMPTY);
  const [errors, setErrors] = useState<NewPasswordErrors>({});
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | { error: AuthFormError | 'expired' }>('idle');

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === 'saving') return;
    const nextErrors = validateNewPassword(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return focusFirstInvalid(formRef.current);
    setStatus('saving');
    const outcome = await changePassword(values.password);
    if (outcome.kind === 'ok') {
      setValues(EMPTY);
      return setStatus('done');
    }
    setStatus({ error: outcome.kind === 'expired' ? 'expired' : outcome.reason });
  };

  const failure = typeof status === 'object' ? status.error : null;

  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-lg font-semibold">
        {a.passwordTitle}
      </h2>
      <form ref={formRef} noValidate onSubmit={onSubmit} className="card mt-4 space-y-5 p-5 sm:p-6" aria-busy={status === 'saving'}>
        <p className="text-sm text-ink-muted">{a.passwordBody}</p>
        {status === 'done' && <Notice tone="success">{a.passwordChanged}</Notice>}
        {failure && <Notice tone="error">{t.auth.errors[failure === 'expired' ? 'server' : failure]}</Notice>}
        <NewPasswordFields
          idPrefix={id}
          locale={locale}
          values={values}
          errors={errors}
          onChange={(key, value) => {
            setValues((prev) => ({ ...prev, [key]: value }));
            if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
            if (status === 'done') setStatus('idle');
          }}
        />
        <div className="flex justify-end">
          <button type="submit" className="btn btn-secondary w-full sm:w-auto" disabled={status === 'saving'}>
            {status === 'saving' && <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />}
            {status === 'saving' ? t.auth.resetting : a.passwordButton}
          </button>
        </div>
      </form>
    </section>
  );
}
