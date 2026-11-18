'use client';

import { useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { track } from '@/lib/analytics';
import { withNext } from '@/lib/auth/next-path';
import { enabledAuthProviders, type OAuthProvider } from '@/lib/auth/providers';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { Notice } from '../form-bits';

/** Official multi-colour "G" (Google brand guidelines: keep the colours, no recolouring). */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5 shrink-0" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** Apple logo (Sign in with Apple: monochrome, follows the button's text colour). */
function AppleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M16.37 1.43c0 1.14-.46 2.22-1.2 3.01-.8.86-2.1 1.52-3.16 1.44-.13-1.1.41-2.25 1.15-3 .83-.87 2.2-1.5 3.21-1.45zM20.5 17.2c-.55 1.27-.82 1.84-1.53 2.96-1 1.56-2.4 3.5-4.14 3.52-1.55.02-1.95-1.01-4.05-1-2.1.01-2.54 1.02-4.09 1-1.74-.02-3.07-1.77-4.07-3.33C-.17 16.02-.46 11.2 1.25 8.6c1.2-1.84 3.1-2.92 4.89-2.92 1.82 0 2.96 1.01 4.46 1.01 1.45 0 2.34-1.01 4.45-1.01 1.59 0 3.28.87 4.48 2.36-3.94 2.16-3.3 7.78.97 9.16z" />
    </svg>
  );
}

const BUTTON_BASE =
  'inline-flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border px-4 py-2.5 text-base font-medium ' +
  'transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 ' +
  'motion-reduce:transition-none motion-reduce:active:scale-100';

/** Brand-guideline colours: Google is white/dark-grey, Apple is black/white; both invert in dark mode. */
const BUTTON_STYLE: Record<OAuthProvider, string> = {
  google:
    'border-[#747775] bg-white text-[#1f1f1f] hover:bg-[#f2f2f2] dark:border-[#8e918f] dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#1f2021]',
  apple: 'border-black bg-black text-white hover:bg-[#1a1a1a] dark:border-white dark:bg-white dark:text-black dark:hover:bg-[#e8e8e8]',
};

/**
 * "Continue with Google / Apple". Renders nothing unless the provider is listed
 * in `NEXT_PUBLIC_AUTH_PROVIDERS`. The OAuth round trip ends at the auth
 * callback, which runs the same profile check as every other sign-in, so a
 * first-time social user without a profile still gets the age + consent
 * onboarding.
 */
export function OAuthButtons({
  locale,
  next,
  providers = enabledAuthProviders(),
}: {
  locale: Locale;
  next: string;
  /** Override for tests; defaults to the env-configured list. */
  providers?: OAuthProvider[];
}) {
  const t = getDictionary(locale).auth;
  const r = routes(locale);
  const [busy, setBusy] = useState<OAuthProvider | null>(null);
  const [failed, setFailed] = useState(false);

  if (providers.length === 0) return null;

  const start = async (provider: OAuthProvider) => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase || busy) return;
    setFailed(false);
    setBusy(provider);
    track('oauth_clicked', { provider });
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}${withNext(r.authCallback, next)}` },
      });
      if (!error) return; // the browser is navigating to the provider
    } catch {
      // handled below
    }
    setBusy(null);
    setFailed(true);
  };

  return (
    <div>
      <div className="flex items-center gap-3 text-sm text-ink-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        {t.oauthDivider}
        <span className="h-px flex-1 bg-line" />
      </div>
      <div role="group" aria-label={t.oauthGroup} className="mt-4 space-y-3">
        {failed && <Notice tone="error">{t.errors.oauthFailed}</Notice>}
        {providers.map((provider) => (
          <button
            key={provider}
            type="button"
            className={`${BUTTON_BASE} ${BUTTON_STYLE[provider]}`}
            onClick={() => void start(provider)}
            disabled={busy !== null}
            aria-busy={busy === provider}
          >
            {busy === provider ? (
              <LoaderCircle className="h-5 w-5 motion-safe:animate-spin" aria-hidden="true" />
            ) : provider === 'google' ? (
              <GoogleMark />
            ) : (
              <AppleMark />
            )}
            {busy === provider ? t.oauthStarting : provider === 'google' ? t.oauthGoogle : t.oauthApple}
          </button>
        ))}
      </div>
    </div>
  );
}
