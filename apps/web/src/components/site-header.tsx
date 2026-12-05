import Link from 'next/link';
import { defaultLocale, getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { AuthMenu } from './auth/auth-menu';
import { LanguageSwitcher } from './language-switcher';
import { Logo } from './logo';

export function SiteHeader({ locale = defaultLocale }: { locale?: Locale }) {
  const t = getDictionary(locale);
  const r = routes(locale);
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-canvas/85">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <Link href={r.home} className="-ml-1 rounded-lg px-1 py-1" aria-label={`${t.meta.siteName} — ${t.common.home}`}>
          {/* The link has an accessible name, so the wordmark can give way on narrow phones. */}
          <Logo wordmarkClassName="max-[419px]:hidden" />
        </Link>
        <nav aria-label={t.nav.label}>
          <ul className="flex items-center gap-1 sm:gap-2">
            {/* Phones reach Explore from the bottom tab bar. */}
            <li className="max-md:hidden">
              <Link href={r.explore} className="btn btn-ghost px-2 sm:px-3">
                {t.nav.explore}
              </Link>
            </li>
            <li className="hidden sm:block">
              <Link href={r.citiesSection} className="btn btn-ghost px-3">
                {t.nav.cities}
              </Link>
            </li>
            <li>
              <LanguageSwitcher locale={locale} />
            </li>
            <li>
              <AuthMenu locale={locale} />
            </li>
            <li>
              <Link href={r.earlyAccessSection} className="btn btn-primary whitespace-nowrap px-3 sm:px-4">
                {t.nav.earlyAccess}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
