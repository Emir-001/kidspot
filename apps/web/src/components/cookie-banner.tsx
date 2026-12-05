'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import {
  openCookieSettings,
  readConsent,
  subscribeConsent,
  subscribeOpenSettings,
  writeConsent,
  type ConsentChoice,
} from '@/lib/cookie-consent';

const getServerSnapshot = () => 'unknown' as const;

/**
 * Non-modal cookie banner. The three choices have identical visual weight
 * (no dark patterns). Hidden during SSR; appears after hydration when no
 * choice is stored, or when reopened from the footer.
 */
export function CookieBanner({ locale }: { locale?: Locale }) {
  const t = getDictionary(locale).cookies;
  const consent = useSyncExternalStore(subscribeConsent, readConsent, getServerSnapshot);
  const [reopened, setReopened] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(
    () =>
      subscribeOpenSettings(() => {
        setReopened(true);
        // Move focus into the banner so keyboard users land on the choices.
        requestAnimationFrame(() => headingRef.current?.focus());
      }),
    [],
  );

  const visible = consent !== 'unknown' && (consent === null || reopened);
  if (!visible) return null;

  const choose = (choice: ConsentChoice) => {
    writeConsent(choice);
    setReopened(false);
  };

  const button = 'btn btn-secondary min-h-11 px-2 text-sm leading-tight sm:px-4';

  return (
    <section
      aria-labelledby="cookie-banner-title"
      // Phones: sits on top of the bottom tab bar and stays compact (short text, one row of buttons).
      className="fixed inset-x-0 bottom-[var(--bottom-nav-h)] z-50 border-t border-line bg-surface shadow-[0_-4px_16px_rgb(0_0_0/0.08)] md:bottom-0 md:pb-[env(safe-area-inset-bottom)]"
    >
      <div className="container-page flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between md:gap-8 md:py-4">
        <div className="max-w-2xl">
          <h2 id="cookie-banner-title" ref={headingRef} tabIndex={-1} className="text-sm font-semibold md:text-base">
            {t.title}
          </h2>
          <p className="mt-0.5 text-sm leading-snug text-ink-muted md:mt-1 md:leading-normal">
            <span className="md:hidden">{t.bodyShort}</span>
            <span className="max-md:hidden">{t.body}</span>{' '}
            <Link href={`${routes(locale).privacy}#${routes(locale).privacyAnchors.cookies}`} hrefLang={locale} className="link">
              {t.policyLink}
            </Link>
          </p>
        </div>
        {/* Same style, size and order weight for all three choices: rejecting is as easy as accepting. */}
        <div className="grid grid-cols-3 gap-2 md:w-auto md:shrink-0">
          <button type="button" className={button} onClick={() => choose('rejected')}>
            {t.rejectAll}
          </button>
          <button type="button" className={button} onClick={() => choose('necessary')}>
            {t.necessaryOnly}
          </button>
          <button type="button" className={button} onClick={() => choose('all')}>
            {t.acceptAll}
          </button>
        </div>
      </div>
    </section>
  );
}

export function CookieSettingsButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="text-left text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline"
      onClick={openCookieSettings}
    >
      {label}
    </button>
  );
}
