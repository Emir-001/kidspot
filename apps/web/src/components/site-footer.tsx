import Link from 'next/link';
import { getDictionary, type Locale } from '@/i18n';
import { getCities } from '@/lib/data';
import { CookieSettingsButton } from './cookie-banner';
import { Logo } from './logo';

const linkClass = 'inline-block py-1 text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline';

export async function SiteFooter({ locale }: { locale?: Locale }) {
  const t = getDictionary(locale);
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
              <Link href="/kesfet" className={linkClass}>
                {t.explore.title}
              </Link>
            </li>
            <li>
              <Link href="/kesfet?acik=1" className={linkClass}>
                {t.filters.openNow}
              </Link>
            </li>
            <li>
              <Link href="/kesfet?fiyat=free" className={linkClass}>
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
                <Link href={`/${city.slug}`} className={linkClass}>
                  {t.explore.titleInCity(city.name)}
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
              <Link href="/gizlilik" className={linkClass}>
                {t.footer.privacy}
              </Link>
            </li>
            <li>
              <Link href="/kullanim-kosullari" className={linkClass}>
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
