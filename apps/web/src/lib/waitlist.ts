/**
 * Early-access waitlist: client-side validation and submission to
 * `POST /waitlist` ({ email, city?, locale?, consent: true }).
 */
import { API_URL } from './config';
import type { WaitlistRequest } from './types';

export interface WaitlistFormValues {
  email: string;
  city: string;
  consent: boolean;
}

export type WaitlistFieldError = 'emailRequired' | 'emailInvalid' | 'consentRequired';

export interface WaitlistErrors {
  email?: WaitlistFieldError;
  consent?: WaitlistFieldError;
}

/** Pragmatic email check: one @, a dot in the domain, no spaces, ≤ 254 chars. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export function validateWaitlist(values: Pick<WaitlistFormValues, 'email' | 'consent'>): WaitlistErrors {
  const errors: WaitlistErrors = {};
  const email = values.email.trim();
  if (email === '') errors.email = 'emailRequired';
  else if (email.length > 254 || !EMAIL_PATTERN.test(email)) errors.email = 'emailInvalid';
  if (values.consent !== true) errors.consent = 'consentRequired';
  return errors;
}

export function hasErrors(errors: WaitlistErrors): boolean {
  return Object.keys(errors).length > 0;
}

export type WaitlistResult =
  | { ok: true; alreadyRegistered: boolean }
  | { ok: false; reason: 'invalid' | 'rateLimited' | 'network' | 'server' };

export function buildWaitlistRequest(values: WaitlistFormValues, locale: string): WaitlistRequest {
  const body: WaitlistRequest = { email: values.email.trim(), locale, consent: true };
  const city = values.city.trim();
  if (city) body.city = city;
  return body;
}

export async function submitWaitlist(
  values: WaitlistFormValues,
  locale: string,
  fetchImpl: typeof fetch = fetch,
): Promise<WaitlistResult> {
  let response: Response;
  try {
    response = await fetchImpl(`${API_URL}/waitlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(buildWaitlistRequest(values, locale)),
    });
  } catch {
    return { ok: false, reason: 'network' };
  }
  if (response.ok) return { ok: true, alreadyRegistered: false };
  if (response.status === 409) return { ok: true, alreadyRegistered: true };
  if (response.status === 400 || response.status === 422) return { ok: false, reason: 'invalid' };
  if (response.status === 429) return { ok: false, reason: 'rateLimited' };
  return { ok: false, reason: 'server' };
}
