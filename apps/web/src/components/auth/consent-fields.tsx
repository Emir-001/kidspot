'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { birthYearOptions, MAX_DISPLAY_NAME_LENGTH, type ConsentValues, type SignUpErrors } from '@/lib/auth/signup';
import { describedBy, FieldError } from '../form-bits';

interface ConsentFieldsProps {
  idPrefix: string;
  locale: Locale;
  values: ConsentValues;
  errors: SignUpErrors;
  onChange: <K extends keyof ConsentValues>(key: K, value: ConsentValues[K]) => void;
}

/**
 * Display name, birth year (select) and the consents. Terms and privacy are
 * two separate, unticked, required boxes; marketing is optional.
 */
export function ConsentFields({ idPrefix, locale, values, errors, onChange }: ConsentFieldsProps) {
  const t = getDictionary(locale);
  const a = t.auth;
  const r = routes(locale);
  const years = useMemo(() => birthYearOptions(), []);
  const id = (name: string) => `${idPrefix}-${name}`;

  const legalLink = (href: string, text: string) => (
    <Link href={href} hrefLang={locale} className="link" target="_blank" rel="noopener">
      {text}
      <span className="sr-only"> {t.common.externalLinkHint}</span>
    </Link>
  );

  const checkbox = (
    key: 'acceptTerms' | 'acceptPrivacy' | 'marketingOptIn',
    label: React.ReactNode,
    required: boolean,
  ) => {
    const error = key === 'marketingOptIn' ? undefined : errors[key];
    return (
      <div>
        <div className="flex items-start gap-3">
          <input
            id={id(key)}
            name={key}
            type="checkbox"
            required={required}
            className="mt-0.5 h-6 w-6 shrink-0 cursor-pointer accent-[var(--primary)]"
            checked={values[key]}
            onChange={(e) => onChange(key, e.target.checked)}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(error && id(`${key}-error`))}
          />
          <label htmlFor={id(key)} className="cursor-pointer text-sm leading-relaxed">
            {label}
          </label>
        </div>
        {error && <FieldError id={id(`${key}-error`)}>{a.errors[error]}</FieldError>}
      </div>
    );
  };

  return (
    <>
      <div>
        <label htmlFor={id('displayName')} className="field-label">
          {a.displayNameLabel}
        </label>
        <input
          id={id('displayName')}
          name="displayName"
          type="text"
          autoComplete="nickname"
          maxLength={MAX_DISPLAY_NAME_LENGTH}
          className="input"
          value={values.displayName}
          onChange={(e) => onChange('displayName', e.target.value)}
          aria-invalid={errors.displayName ? true : undefined}
          aria-describedby={describedBy(errors.displayName && id('displayName-error'), id('displayName-hint'))}
        />
        <p id={id('displayName-hint')} className="mt-1.5 text-sm text-ink-muted">
          {a.displayNameHint}
        </p>
        {errors.displayName && (
          <FieldError id={id('displayName-error')}>{a.errors[errors.displayName]}</FieldError>
        )}
      </div>

      <div>
        <label htmlFor={id('birthYear')} className="field-label">
          {a.birthYearLabel}
        </label>
        <select
          id={id('birthYear')}
          name="birthYear"
          required
          autoComplete="bday-year"
          className="input sm:max-w-[12rem]"
          value={values.birthYear}
          onChange={(e) => onChange('birthYear', e.target.value)}
          aria-invalid={errors.birthYear ? true : undefined}
          aria-describedby={describedBy(errors.birthYear && id('birthYear-error'), id('birthYear-hint'))}
        >
          <option value="">{a.birthYearPlaceholder}</option>
          {years.map((year) => (
            <option key={year} value={String(year)}>
              {year}
            </option>
          ))}
        </select>
        <p id={id('birthYear-hint')} className="mt-1.5 text-sm text-ink-muted">
          {a.birthYearHint}
        </p>
        {errors.birthYear && <FieldError id={id('birthYear-error')}>{a.errors[errors.birthYear]}</FieldError>}
      </div>

      <fieldset className="space-y-4">
        <legend className="field-label">{a.consentsLegend}</legend>
        {checkbox(
          'acceptTerms',
          <>
            {a.terms.before}
            {legalLink(r.terms, a.terms.link)}
            {a.terms.after}
          </>,
          true,
        )}
        {checkbox(
          'acceptPrivacy',
          <>
            {a.privacy.before}
            {legalLink(`${r.privacy}#${r.privacyAnchors.membership}`, a.privacy.link)}
            {a.privacy.after}
          </>,
          true,
        )}
        {checkbox('marketingOptIn', a.marketing, false)}
      </fieldset>
    </>
  );
}
