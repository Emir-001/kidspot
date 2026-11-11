/**
 * Cookie consent state, stored in a first-party cookie so the server could
 * read it later (e.g. to decide whether to render analytics).
 *
 * - `rejected`  — user rejected all optional cookies
 * - `necessary` — user explicitly chose strictly necessary cookies only
 * - `all`       — user accepted optional (analytics) cookies
 *
 * Only `all` permits non-essential cookies. No optional cookies exist yet.
 */
export type ConsentChoice = 'rejected' | 'necessary' | 'all';

export const CONSENT_COOKIE = 'ks_consent';
const MAX_AGE_SECONDS = 60 * 60 * 24 * 180; // 6 months, then ask again
const CHANGE_EVENT = 'ks:consent-change';
const OPEN_EVENT = 'ks:open-cookie-settings';

export function parseConsent(cookieHeader: string): ConsentChoice | null {
  const match = cookieHeader.split(';').find((part) => part.trim().startsWith(`${CONSENT_COOKIE}=`));
  const value = match?.split('=')[1]?.trim();
  return value === 'rejected' || value === 'necessary' || value === 'all' ? value : null;
}

export function readConsent(): ConsentChoice | null {
  if (typeof document === 'undefined') return null;
  return parseConsent(document.cookie);
}

export function writeConsent(choice: ConsentChoice): void {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CONSENT_COOKIE}=${choice}; Max-Age=${MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function subscribeConsent(callback: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, callback);
  return () => window.removeEventListener(CHANGE_EVENT, callback);
}

export function openCookieSettings(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function subscribeOpenSettings(callback: () => void): () => void {
  window.addEventListener(OPEN_EVENT, callback);
  return () => window.removeEventListener(OPEN_EVENT, callback);
}
