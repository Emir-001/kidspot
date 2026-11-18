'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { LoaderCircle } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { track } from '@/lib/analytics';
import { signOutQuietly, syncProfile } from '@/lib/auth/complete';
import { syncFailure, type AuthFormError } from '@/lib/auth/supabase-errors';
import { buildSyncBody, isOldEnough, validateConsents, type ConsentValues, type SignUpErrors } from '@/lib/auth/signup';
import { focusFirstInvalid, Notice } from '../form-bits';
import { UnderageNotice } from './auth-states';
import { ConsentFields } from './consent-fields';

const EMPTY: ConsentValues = {
  displayName: '',
  birthYear: '',
  acceptTerms: false,
  acceptPrivacy: false,
  marketingOptIn: false,
};

/**
 * Short onboarding for a signed-in user without a profile (`profile_incomplete`),
 * e.g. when the confirmation link was opened on another device.
 */
export function OnboardingForm({ locale, onDone }: { locale: Locale; onDone: () => void }) {
  const t = getDictionary(locale).auth;
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const alertRef = useRef<HTMLDivElement>(null);
  const [values, setValues] = useState<ConsentValues>(EMPTY);
  const [errors, setErrors] = useState<SignUpErrors>({});
  const [status, setStatus] = useState<'idle' | 'saving' | 'underage' | 'error'>('idle');
  const [failure, setFailure] = useState<AuthFormError>('server');

  const update = <K extends keyof ConsentValues>(key: K, value: ConsentValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (errors[key as keyof SignUpErrors]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status === 'saving') return;
    const nextErrors = validateConsents(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }
    setStatus('saving');
    // An auth account already exists here, so an under-18 year still goes to the
    // API: it answers 403 `age_restricted` and deletes the account and its data.
    const underage = !isOldEnough(Number(values.birthYear));
    const outcome = await syncProfile(buildSyncBody(values, locale));
    if (outcome.kind === 'ready') {
      track('signup_completed');
      return onDone();
    }
    if (outcome.kind === 'ageRestricted' || underage) {
      track('signup_underage');
      setValues(EMPTY);
      if (outcome.kind !== 'ageRestricted') await signOutQuietly();
      return setStatus('underage');
    }
    setFailure(outcome.kind === 'error' ? syncFailure(outcome.reason) : 'server');
    setStatus('error');
    requestAnimationFrame(() => alertRef.current?.focus());
  };

  if (status === 'underage') return <UnderageNotice locale={locale} />;

  return (
    <form ref={formRef} noValidate onSubmit={onSubmit} className="card space-y-5 p-5 sm:p-6" aria-labelledby={`${id}-title`}>
      <div>
        <h2 id={`${id}-title`} className="text-xl font-semibold">
          {t.onboardingTitle}
        </h2>
        <p className="mt-1 text-ink-muted">{t.onboardingLead}</p>
      </div>
      {status === 'error' && (
        <Notice tone="error" focusRef={alertRef}>
          {t.errors[failure]}
        </Notice>
      )}
      <ConsentFields idPrefix={id} locale={locale} values={values} errors={errors} onChange={update} />
      <div className="flex justify-end">
        <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={status === 'saving'}>
          {status === 'saving' && <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />}
          {status === 'saving' ? t.saving : t.onboardingSubmit}
        </button>
      </div>
    </form>
  );
}
