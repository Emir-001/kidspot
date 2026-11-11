import type { Metadata } from 'next';
import Link from 'next/link';
import { SearchX } from 'lucide-react';
import { Logo } from '@/components/logo';
import { getDictionary, localeTags } from '@/i18n';
import { routes } from '@/i18n/routes';
import { SITE_URL } from '@/lib/config';
import './globals.css';

/**
 * 404 for URLs that match no route at all. Turkish and English pages have
 * separate root layouts, so there is no shared layout to render a 404 inside
 * (see `experimental.globalNotFound`). Bilingual, since the locale is unknown.
 */
const tr = getDictionary('tr');
const en = getDictionary('en');

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${tr.errors.notFoundTitle} · ${en.errors.notFoundTitle} | KidSpot`,
  robots: { index: false },
};

export default function GlobalNotFound() {
  return (
    <html lang={localeTags.tr}>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <header className="border-b border-line">
          <div className="container-page flex h-16 items-center">
            <Link href="/" className="-ml-1 rounded-lg px-1 py-1" aria-label={`KidSpot — ${tr.common.home}`}>
              <Logo />
            </Link>
          </div>
        </header>
        <main className="container-page flex flex-1 flex-col items-center py-24 text-center">
          <SearchX className="h-12 w-12 text-ink-muted" aria-hidden="true" />
          <h1 className="mt-6 text-3xl font-bold">{tr.errors.notFoundTitle}</h1>
          <p className="mt-3 max-w-md text-ink-muted">{tr.errors.notFoundBody}</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href={routes('tr').explore} className="btn btn-primary">
              {tr.errors.goExplore}
            </Link>
            <Link href={routes('tr').home} className="btn btn-secondary">
              {tr.errors.backHome}
            </Link>
          </div>
          <div lang={localeTags.en} className="mt-12 border-t border-line pt-8">
            <p className="font-semibold">{en.errors.notFoundTitle}</p>
            <p className="mt-1 text-sm text-ink-muted">
              {en.errors.notFoundBody}{' '}
              <Link href={routes('en').home} className="link" hrefLang="en">
                {en.errors.backHome}
              </Link>
            </p>
          </div>
        </main>
      </body>
    </html>
  );
}
