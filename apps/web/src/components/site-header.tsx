import Link from 'next/link';
import { getDictionary, type Locale } from '@/i18n';
import { Logo } from './logo';

export function SiteHeader({ locale }: { locale?: Locale }) {
  const t = getDictionary(locale);
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 backdrop-blur supports-[backdrop-filter]:bg-canvas/85">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Link href="/" className="-ml-1 rounded-lg px-1 py-1" aria-label={`${t.meta.siteName} — ${t.common.home}`}>
          <Logo />
        </Link>
        <nav aria-label={t.nav.label}>
          <ul className="flex items-center gap-1 sm:gap-2">
            <li>
              <Link href="/kesfet" className="btn btn-ghost px-3">
                {t.nav.explore}
              </Link>
            </li>
            <li className="hidden sm:block">
              <Link href="/#sehirler" className="btn btn-ghost px-3">
                {t.nav.cities}
              </Link>
            </li>
            <li>
              <Link href="/#erken-erisim" className="btn btn-primary px-4">
                {t.nav.earlyAccess}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
