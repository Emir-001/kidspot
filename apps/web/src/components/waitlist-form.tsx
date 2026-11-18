'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { CircleAlert, CircleCheck, LoaderCircle } from 'lucide-react';
import { getDictionary, type Locale, defaultLocale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { track } from '@/lib/analytics';
import {
  MIN_FILL_MS,
  hasErrors,
  isLikelyBot,
  submitWaitlist,
  validateWaitlist,
  type WaitlistErrors,
  type WaitlistResult,
} from '@/lib/waitlist';

interface WaitlistFormProps {
  cities: { slug: string; name: string }[];
  locale?: Locale;
  /** Injected in tests; defaults to the real API call. */
  submit?: typeof submitWaitlist;
  /** Minimum time before a submit counts as human; overridden in tests. */
  minFillMs?: number;
}

type Status = { kind: 'idle' } | { kind: 'submitting' } | { kind: 'done'; result: WaitlistResult };

export function WaitlistForm({ cities, locale = defaultLocale, submit = submitWaitlist, minFillMs = MIN_FILL_MS }: WaitlistFormProps) {
  const t = getDictionary(locale).waitlist;
  const id = useId();
  const emailRef = useRef<HTMLInputElement>(null);
  const consentRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);

  const shownAt = useRef(0);
  useEffect(() => {
    shownAt.current = Date.now();
  }, []);

  const [honeypot, setHoneypot] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<WaitlistErrors>({});
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status.kind === 'submitting') return;

    const nextErrors = validateWaitlist({ email, consent });
    setErrors(nextErrors);
    if (hasErrors(nextErrors)) {
      (nextErrors.email ? emailRef : consentRef).current?.focus();
      return;
    }

    // Bots get a fake success so they learn nothing; the API is never called.
    if (isLikelyBot({ honeypot, elapsedMs: Date.now() - shownAt.current }, minFillMs)) {
      setStatus({ kind: 'done', result: { ok: true, alreadyRegistered: false } });
      requestAnimationFrame(() => statusRef.current?.focus());
      return;
    }

    setStatus({ kind: 'submitting' });
    const result = await submit({ email, city, consent }, locale);
    track('waitlist_submitted', {
      result: result.ok ? (result.alreadyRegistered ? 'duplicate' : 'success') : 'error',
      hasCity: city.trim() !== '',
    });
    setStatus({ kind: 'done', result });
    requestAnimationFrame(() => statusRef.current?.focus());
  };

  if (status.kind === 'done' && status.result.ok) {
    const already = status.result.alreadyRegistered;
    return (
      <div
        ref={statusRef}
        tabIndex={-1}
        role="status"
        className="card flex items-start gap-3 border-success/40 bg-success-soft p-5"
      >
        <CircleCheck className="mt-0.5 h-6 w-6 shrink-0 text-success" aria-hidden="true" />
        <div>
          <p className="font-semibold">{already ? t.alreadyTitle : t.successTitle}</p>
          <p className="mt-1 text-sm">{already ? t.alreadyBody : t.successBody}</p>
        </div>
      </div>
    );
  }

  const submitting = status.kind === 'submitting';
  const failure = status.kind === 'done' && !status.result.ok ? status.result.reason : null;
  const emailErrorId = `${id}-email-error`;
  const consentErrorId = `${id}-consent-error`;

  return (
    <form noValidate onSubmit={onSubmit} className="card space-y-5 p-5 sm:p-6" aria-busy={submitting}>
      {failure && (
        <div
          ref={statusRef}
          tabIndex={-1}
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{t.errors[failure]}</span>
        </div>
      )}

      {/* Honeypot: invisible and unreachable for people and assistive tech; bots tend to fill every input. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor={`${id}-website`}>Website</label>
        <input
          id={`${id}-website`}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      <div>
        <label htmlFor={`${id}-email`} className="field-label">
          {t.emailLabel}
        </label>
        <input
          ref={emailRef}
          id={`${id}-email`}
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
          aria-describedby={errors.email ? `${emailErrorId} ${id}-email-hint` : `${id}-email-hint`}
        />
        <p id={`${id}-email-hint`} className="mt-1.5 text-sm text-ink-muted">
          {t.emailHint}
        </p>
        {errors.email && (
          <p id={emailErrorId} className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-danger">
            <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t.errors[errors.email]}
          </p>
        )}
      </div>

      <div>
        <label htmlFor={`${id}-city`} className="field-label">
          {t.cityLabel}
        </label>
        <select
          id={`${id}-city`}
          name="city"
          className="input"
          value={city}
          onChange={(e) => setCity(e.target.value)}
        >
          <option value="">{t.cityNone}</option>
          {cities.map((c) => (
            <option key={c.slug} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="flex items-start gap-3">
          <input
            ref={consentRef}
            id={`${id}-consent`}
            name="consent"
            type="checkbox"
            required
            className="mt-0.5 h-6 w-6 shrink-0 cursor-pointer accent-[var(--primary)]"
            checked={consent}
            onChange={(e) => {
              setConsent(e.target.checked);
              if (errors.consent) setErrors((prev) => ({ ...prev, consent: undefined }));
            }}
            aria-invalid={errors.consent ? true : undefined}
            aria-describedby={errors.consent ? consentErrorId : undefined}
          />
          <label htmlFor={`${id}-consent`} className="cursor-pointer text-sm leading-relaxed">
            {t.consentLabel}{' '}
            <span className="text-ink-muted">
              {t.consentPolicyPrefix}{' '}
              <Link href={`${routes(locale).privacy}#${routes(locale).privacyAnchors.earlyAccess}`} hrefLang={locale} className="link">
                {t.consentPolicyLink}
              </Link>
              .
            </span>
          </label>
        </div>
        {errors.consent && (
          <p id={consentErrorId} className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-danger">
            <CircleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
            {t.errors[errors.consent]}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-ink-muted">{t.adultsOnly}</p>
        <button type="submit" className="btn btn-primary w-full sm:w-auto" disabled={submitting}>
          {submitting && <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />}
          {submitting ? t.submitting : t.submit}
        </button>
      </div>
    </form>
  );
}
