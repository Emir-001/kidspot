/**
 * Post-login redirect target from `?next=`. Only same-site relative paths are
 * accepted (`/kesfet?sehir=istanbul#x`); absolute URLs, protocol-relative
 * `//host`, backslash tricks and control characters fall back to `fallback`.
 */
export function safeNextPath(raw: string | null | undefined, fallback: string): string {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 2048) return fallback;
  if (!raw.startsWith('/') || raw.startsWith('//')) return fallback;
  // Backslashes are treated as "/" by browsers; control chars/whitespace can hide a scheme.
  if (/[\\\s]/.test(raw) || hasControlChar(raw)) return fallback;
  try {
    const base = 'http://kidspot.invalid';
    const url = new URL(raw, base);
    if (url.origin !== base) return fallback;
    // Never bounce back into the auth callback (it would loop).
    if (/^\/(en\/)?auth\/callback/.test(url.pathname)) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/** `/giris?next=/mekan/x` style link to an auth page that returns to `next`. */
export function withNext(authPath: string, next: string | null | undefined): string {
  if (!next) return authPath;
  const safe = safeNextPath(next, '');
  return safe ? `${authPath}?next=${encodeURIComponent(safe)}` : authPath;
}
