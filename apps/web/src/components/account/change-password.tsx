'use client';

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import {
  changePassword,
  getPasswordAccount,
  validatePasswordChange,
  verifyCurrentPassword,
  type ChangePasswordErrors,
  type ChangePasswordValues,
  type PasswordAccount,
} from '@/lib/auth/password';
import type { AuthFormError } from '@/lib/auth/supabase-errors';
import { NewPasswordFields } from '../auth/new-password-fields';
import { describedBy, FieldError, focusFirstInvalid, Notice } from '../form-bits';

const EMPTY: ChangePasswordValues = { current: '', password: '', confirm: '' };

type AccountState = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; account: PasswordAccount };

/**
 * "Change password" for a signed-in user. Supabase's `updateUser({ password })`
 * does not ask for the current password (`secure_password_change` is off), so
 * the form re-authenticates with it first (`verifyCurrentPassword`). Accounts
 * created with Google / Apple have no password yet: they get a note instead of
 * the current-password field and set their first one. Other devices are signed out.
 */
export function ChangePasswordSection({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const a = t.account;
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [account, setAccount] = useState<AccountState>({ kind: 'loading' });
  const [values, setValues] = useState<ChangePasswordValues>(EMPTY);
  const [errors, setErrors] = useState<ChangePasswordErrors>({});
  const [showCurrent, setShowCurrent] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | { error: AuthFormError | 'expired' }>('idle');

  const loadAccount = useCallback(async () => {
    const outcome = await getPasswordAccount();
    setAccount(outcome.kind === 'ok' ? { kind: 'ready', account: outcome.account } : { kind: 'error' });
  }, []);

  useEffect(() => {
    // State is only set after the awaited Supabase call.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAccount();
  }, [loadAccount]);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === 'saving' || account.kind !== 'ready') return;
    const { hasPassword } = account.account;
    const nextErrors = validatePasswordChange(values, { requireCurrent: hasPassword });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return focusFirstInvalid(formRef.current);

    setStatus('saving');
    if (hasPassword) {
      const verified = await verifyCurrentPassword(account.account, values.current);
      if (verified.kind === 'wrong') {
        setErrors({ current: 'currentPasswordWrong' });
        setStatus('idle');
        return focusFirstInvalid(formRef.current);
      }
      if (verified.kind === 'error') return setStatus({ error: verified.reason });
    }

    const outcome = await changePassword(values.password);
    if (outcome.kind === 'ok') {
      setValues(EMPTY);
      setStatus('done');
      // A Google / Apple account now has a password: ask for it next time.
      if (!hasPassword) void loadAccount();
      return;
    }
    if (outcome.kind === 'error' && (outcome.reason === 'weakPassword' || outcome.reason === 'samePassword')) {
      setErrors({ password: outcome.reason });
      setStatus('idle');
      return focusFirstInvalid(formRef.current);
    }
    setStatus({ error: outcome.kind === 'expired' ? 'expired' : outcome.reason });
  };

  const failure = typeof status === 'object' ? status.error : null;
  const f = (name: string) => `${id}-${name}`;

  const onFieldChange = (key: keyof ChangePasswordValues, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
    if (status === 'done') setStatus('idle');
  };

  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-lg font-semibold">
        {a.passwordTitle}
      </h2>
      {account.kind === 'loading' && <div className="skeleton mt-4 h-64" role="status" aria-label={t.common.loading} />}
      {account.kind === 'error' && (
        <Notice tone="error" title={a.passwordAccountError} className="mt-4">
          <button type="button" className="btn btn-secondary mt-1" onClick={() => void loadAccount()}>
            {t.common.retry}
          </button>
        </Notice>
      )}
      {account.kind === 'ready' && (
        <form
          ref={formRef}
          noValidate
          onSubmit={onSubmit}
          className="card mt-4 space-y-5 p-5 sm:p-6"
          aria-busy={status === 'saving'}
        >
          {account.account.hasPassword ? (
            <p className="text-sm text-ink-muted">{a.passwordBody}</p>
          ) : (
            <Notice tone="info">{a.passwordOauthNote}</Notice>
          )}
          {status === 'done' && <Notice tone="success">{a.passwordChanged}</Notice>}
          {failure && <Notice tone="error">{t.auth.errors[failure === 'expired' ? 'server' : failure]}</Notice>}
          {account.account.hasPassword && (
            <div>
              <label htmlFor={f('current')} className="field-label">
                {t.auth.currentPasswordLabel}
              </label>
              <div className="relative">
                <input
                  id={f('current')}
                  name="current-password"
                  type={showCurrent ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  maxLength={72}
                  className="input pr-14"
                  value={values.current}
                  onChange={(e) => onFieldChange('current', e.target.value)}
                  aria-invalid={errors.current ? true : undefined}
                  aria-describedby={describedBy(errors.current && f('current-error'))}
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-ink-muted hover:text-ink"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label={showCurrent ? t.auth.hidePassword : t.auth.showPassword}
                  aria-pressed={showCurrent}
                >
                  {showCurrent ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
              {errors.current && <FieldError id={f('current-error')}>{t.auth.errors[errors.current]}</FieldError>}
            </div>
          )}
          <NewPasswordFields
            idPrefix={id}
            locale={locale}
            values={values}
            errors={errors}
            onChange={(key, value) => onFieldChange(key, value)}
          />
          <div className="flex justify-end">
            <button type="submit" className="btn btn-secondary w-full sm:w-auto" disabled={status === 'saving'}>
              {status === 'saving' && <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />}
              {status === 'saving' ? t.auth.resetting : a.passwordButton}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
