import Link from 'next/link';
import { defaultLocale, getDictionary, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { exploreHref } from '@/lib/filters';
import { cityDisplayName } from '@/lib/text';
import { getCities } from '@/lib/data';
import { CookieSettingsButton } from './cookie-banner';
import { Logo } from './logo';

const linkClass = 'inline-block py-1 text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline';

export async function SiteFooter({ locale = defaultLocale }: { locale?: Locale }) {
  const t = getDictionary(locale);
  const r = routes(locale);
  const { data: cities } = await getCities();
  const year = new Date().getFullYear();

  return (
    <footer className="mt-20 border-t border-line bg-surface-muted/60">
      <div className="container-page grid gap-10 py-12 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2 lg:col-span-1">
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-ink-muted">{t.footer.tagline}</p>
        </div>

        <nav aria-labelledby="footer-explore">
          <h2 id="footer-explore" className="text-sm font-semibold">
            {t.footer.explore}
          </h2>
          <ul className="mt-3 space-y-1">
            <li>
              <Link href={r.explore} className={linkClass}>
                {t.explore.title}
              </Link>
            </li>
            <li>
              <Link href={exploreHref({ openNow: true }, locale)} className={linkClass}>
                {t.filters.openNow}
              </Link>
            </li>
            <li>
              <Link href={exploreHref({ priceRange: 'free' }, locale)} className={linkClass}>
                {t.priceRanges.free}
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-labelledby="footer-cities">
          <h2 id="footer-cities" className="text-sm font-semibold">
            {t.footer.cities}
          </h2>
          <ul className="mt-3 space-y-1">
            {cities.slice(0, 6).map((city) => (
              <li key={city.slug}>
                <Link href={r.city(city.slug)} className={linkClass}>
                  {t.explore.titleInCity(cityDisplayName(city.name, locale))}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-labelledby="footer-legal">
          <h2 id="footer-legal" className="text-sm font-semibold">
            {t.footer.legal}
          </h2>
          <ul className="mt-3 space-y-1">
            <li>
              <Link href={r.privacy} hrefLang={locale} className={linkClass}>
                {t.footer.privacy}
              </Link>
            </li>
            <li>
              <Link href={r.terms} hrefLang={locale} className={linkClass}>
                {t.footer.terms}
              </Link>
            </li>
            <li className="py-1">
              <CookieSettingsButton label={t.footer.cookieSettings} />
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-line">
        <p className="container-page py-5 text-sm text-ink-muted">
          © {year} KidSpot. {t.footer.rights}
        </p>
      </div>
    </footer>
  );
}
