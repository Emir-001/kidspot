'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import type { NewPasswordErrors, NewPasswordValues } from '@/lib/auth/password';
import { passwordStrength } from '@/lib/auth/signup';
import { describedBy, FieldError } from '../form-bits';
import { PasswordRulesHint } from './password-rules-hint';
import { PasswordStrengthMeter } from './password-strength';

/** New password + confirmation with show/hide and the strength hint (reset and account change). */
export function NewPasswordFields({
  idPrefix,
  locale,
  values,
  errors,
  onChange,
}: {
  idPrefix: string;
  locale: Locale;
  values: NewPasswordValues;
  errors: NewPasswordErrors;
  onChange: (key: keyof NewPasswordValues, value: string) => void;
}) {
  const t = getDictionary(locale).auth;
  const [show, setShow] = useState(false);
  const f = (name: string) => `${idPrefix}-${name}`;
  const strength = values.password ? passwordStrength(values.password) : null;

  return (
    <>
      <div>
        <label htmlFor={f('new')} className="field-label">
          {t.newPasswordLabel}
        </label>
        <div className="relative">
          <input
            id={f('new')}
            name="new-password"
            type={show ? 'text' : 'password'}
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={72}
            className="input pr-14"
            value={values.password}
            onChange={(e) => onChange('password', e.target.value)}
            aria-invalid={errors.password ? true : undefined}
            aria-describedby={describedBy(errors.password && f('new-error'), f('new-hint'), strength && f('strength'))}
          />
          <button
            type="button"
            className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-ink-muted hover:text-ink"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? t.hidePassword : t.showPassword}
            aria-pressed={show}
          >
            {show ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
        <PasswordRulesHint id={f('new-hint')} locale={locale} password={values.password} />
        {strength && <PasswordStrengthMeter id={f('strength')} locale={locale} strength={strength} />}
        {errors.password && <FieldError id={f('new-error')}>{t.errors[errors.password]}</FieldError>}
      </div>

      <div>
        <label htmlFor={f('confirm')} className="field-label">
          {t.confirmPasswordLabel}
        </label>
        <input
          id={f('confirm')}
          name="confirm-password"
          type={show ? 'text' : 'password'}
          autoComplete="new-password"
          required
          maxLength={72}
          className="input"
          value={values.confirm}
          onChange={(e) => onChange('confirm', e.target.value)}
          aria-invalid={errors.confirm ? true : undefined}
          aria-describedby={describedBy(errors.confirm && f('confirm-error'))}
        />
        {errors.confirm && <FieldError id={f('confirm-error')}>{t.errors[errors.confirm]}</FieldError>}
      </div>
    </>
  );
}
