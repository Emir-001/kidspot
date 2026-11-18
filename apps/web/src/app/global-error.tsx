'use client';

import { useEffect } from 'react';
import { CircleAlert } from 'lucide-react';
import { getDictionary, localeTags } from '@/i18n';
import { reportError } from '@/lib/report-error';
import './globals.css';

/**
 * Last-resort error page for failures in a root layout (which `error.tsx`
 * cannot catch). It replaces the whole document, so it renders its own
 * `<html>`/`<body>`; the locale is unknown here, hence bilingual. Plain `<a>`
 * links instead of `next/link`: the router may be what broke.
 */
const tr = getDictionary('tr');
const en = getDictionary('en');

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
    reportError(error);
  }, [error]);

  return (
    <html lang={localeTags.tr}>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <main id="main" className="container-page flex flex-1 flex-col items-center justify-center py-24 text-center">
          <div role="alert" className="flex flex-col items-center">
            <CircleAlert className="h-12 w-12 text-danger" aria-hidden="true" />
            <h1 className="mt-6 text-3xl font-bold">{tr.errors.genericTitle}</h1>
            <p className="mt-3 max-w-md text-ink-muted">{tr.errors.genericBody}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <button type="button" className="btn btn-primary" onClick={reset}>
                {tr.common.retry}
              </button>
              {/* Hard navigation on purpose: reloads the app after a root-level failure. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className="btn btn-secondary">
                {tr.errors.backHome}
              </a>
            </div>
          </div>
          <div lang={localeTags.en} className="mt-12 border-t border-line pt-8">
            <p className="font-semibold">{en.errors.genericTitle}</p>
            <p className="mt-1 max-w-md text-sm text-ink-muted">{en.errors.genericBody}</p>
            <p className="mt-3 text-sm">
              <button type="button" className="link" onClick={reset}>
                {en.common.retry}
              </button>
              {' · '}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/en" className="link" hrefLang="en">
                {en.errors.backHome}
              </a>
            </p>
          </div>
        </main>
      </body>
    </html>
  );
}
