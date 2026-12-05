/**
 * Sign-up / onboarding rules shared by the forms: email + password checks,
 * the 18+ age gate (birth year only) and the separate, unticked consents.
 */
import { MIN_PASSWORD_LENGTH, passwordRuleError } from './password-rules';

/** Accounts are for adults only. Under-18s are refused and nothing is stored. */
export const MIN_ACCOUNT_AGE = 18;

/** Version of the terms + privacy texts the user accepts (date of the last update). */
export const POLICY_VERSION = '2026-11-17';

export { MIN_PASSWORD_LENGTH };
export const MAX_DISPLAY_NAME_LENGTH = 40;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

/**
 * Age gate on birth year alone, worst case (the birthday may not have come yet
 * this UTC year): `currentYear - birthYear - 1 >= 18`. In 2026, 2007 and
 * earlier pass and 2008 is refused until 2027. Same rule as the API, so the
 * client refusal and a 403 `age_restricted` agree.
 */
export function isOldEnough(birthYear: number, currentYear: number = new Date().getUTCFullYear()): boolean {
  return currentYear - birthYear - 1 >= MIN_ACCOUNT_AGE;
}

/**
 * Options for the birth-year select, newest first (age ~10 … 100). Years below
 * the age gate stay in the list so an under-18 visitor gets a clear refusal
 * instead of a select that silently has no matching year.
 */
export function birthYearOptions(currentYear: number = new Date().getUTCFullYear()): number[] {
  const years: number[] = [];
  for (let y = currentYear - 10; y >= currentYear - 100; y--) years.push(y);
  return years;
}

export type PasswordStrength = 'weak' | 'medium' | 'strong';

/** A hint on top of the rules: a password the server would refuse is always "weak". */
export function passwordStrength(password: string): PasswordStrength {
  if (passwordRuleError(password)) return 'weak';
  const variety = [/[a-zçğıöşü]/, /[A-ZÇĞİÖŞÜ]/, /\d/, /[^\p{L}\d]/u].filter((re) => re.test(password)).length;
  if (password.length >= 12 && variety >= 3) return 'strong';
  if (variety >= 2) return 'medium';
  return 'weak';
}

export type ConsentField = 'birthYear' | 'acceptTerms' | 'acceptPrivacy';
export type SignUpField = 'email' | 'password' | 'displayName' | ConsentField;

export type SignUpError =
  | 'emailRequired'
  | 'emailInvalid'
  | 'passwordRequired'
  | 'passwordTooShort'
  | 'passwordWeak'
  | 'displayNameTooLong'
  | 'birthYearRequired'
  | 'termsRequired'
  | 'privacyRequired';

export type SignUpErrors = Partial<Record<SignUpField, SignUpError>>;

export interface ConsentValues {
  /** `''` until chosen. */
  birthYear: string;
  displayName: string;
  acceptTerms: boolean;
  acceptPrivacy: boolean;
  marketingOptIn: boolean;
}

export interface SignUpValues extends ConsentValues {
  email: string;
  password: string;
}

/** Birth year, display name and the two required consents (also the onboarding form). */
export function validateConsents(values: ConsentValues): SignUpErrors {
  const errors: SignUpErrors = {};
  if (values.displayName.trim().length > MAX_DISPLAY_NAME_LENGTH) errors.displayName = 'displayNameTooLong';
  if (!/^\d{4}$/.test(values.birthYear)) errors.birthYear = 'birthYearRequired';
  if (values.acceptTerms !== true) errors.acceptTerms = 'termsRequired';
  if (values.acceptPrivacy !== true) errors.acceptPrivacy = 'privacyRequired';
  return errors;
}

export function validateSignUp(values: SignUpValues): SignUpErrors {
  const errors: SignUpErrors = {};
  const email = values.email.trim();
  if (email === '') errors.email = 'emailRequired';
  else if (email.length > 254 || !EMAIL_PATTERN.test(email)) errors.email = 'emailInvalid';
  if (values.password === '') errors.password = 'passwordRequired';
  else {
    const passwordError = passwordRuleError(values.password);
    if (passwordError) errors.password = passwordError;
  }
  return { ...errors, ...validateConsents(values) };
}

/** Email check for the sign-in forms. */
export function validateEmail(email: string): 'emailRequired' | 'emailInvalid' | null {
  const value = email.trim();
  if (value === '') return 'emailRequired';
  if (value.length > 254 || !EMAIL_PATTERN.test(value)) return 'emailInvalid';
  return null;
}

/** Body of `POST /auth/sync`. */
export interface AuthSyncBody {
  birthYear: number;
  displayName?: string;
  locale: string;
  acceptTerms: true;
  acceptPrivacy: true;
  marketingOptIn: boolean;
  policyVersion: string;
}

/** Call only after `validateConsents` passed and the age gate allowed the year. */
export function buildSyncBody(values: ConsentValues, locale: string): AuthSyncBody {
  const displayName = values.displayName.trim();
  return {
    birthYear: Number(values.birthYear),
    ...(displayName ? { displayName } : {}),
    locale,
    acceptTerms: true,
    acceptPrivacy: true,
    marketingOptIn: values.marketingOptIn === true,
    policyVersion: POLICY_VERSION,
  };
}

/**
 * Between sign-up and the email-confirmation return, the sync body waits in
 * this browser's localStorage (nothing is stored server-side before the user
 * confirms). A link opened on another device falls back to the onboarding form.
 */
const PENDING_KEY = 'ks_pending_signup';

interface PendingSignUp {
  email: string;
  body: AuthSyncBody;
  savedAt: number;
}

const PENDING_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function savePendingSignUp(email: string, body: AuthSyncBody): void {
  try {
    const value: PendingSignUp = { email: email.trim().toLowerCase(), body, savedAt: Date.now() };
    window.localStorage.setItem(PENDING_KEY, JSON.stringify(value));
  } catch {
    // Storage blocked: the onboarding form will ask again after confirmation.
  }
}

export function readPendingSignUp(email: string | null | undefined): AuthSyncBody | null {
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as PendingSignUp;
    const fresh = Date.now() - value.savedAt < PENDING_TTL_MS;
    if (!fresh || !email || value.email !== email.trim().toLowerCase()) return null;
    return value.body;
  } catch {
    return null;
  }
}

export function clearPendingSignUp(): void {
  try {
    window.localStorage.removeItem(PENDING_KEY);
  } catch {
    // ignore
  }
}
