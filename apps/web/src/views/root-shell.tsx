import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { AnalyticsProvider } from '@/components/analytics';
import { CookieBanner } from '@/components/cookie-banner';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getDictionary, localeTags, ogLocales, type Locale } from '@/i18n';
import { routes } from '@/i18n/routes';
import { SITE_URL } from '@/lib/config';
import { languageAlternates } from '@/lib/seo';

const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-inter',
});

/** Defaults for every page of a locale; pages override title/description/canonical. */
export function rootMetadata(locale: Locale): Metadata {
  const t = getDictionary(locale);
  const home = routes(locale).home;
  return {
    metadataBase: new URL(SITE_URL),
    title: {
      default: t.meta.defaultTitle,
      template: `%s | ${t.meta.siteName}`,
    },
    description: t.meta.description,
    applicationName: t.meta.siteName,
    alternates: { canonical: home, languages: languageAlternates({ tr: routes('tr').home, en: routes('en').home }) },
    openGraph: {
      type: 'website',
      siteName: t.meta.siteName,
      locale: ogLocales[locale],
      title: t.meta.defaultTitle,
      description: t.meta.description,
      url: home,
    },
    twitter: { card: 'summary_large_image' },
    formatDetection: { telephone: false },
  };
}

export const rootViewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbf8f3' },
    { media: '(prefers-color-scheme: dark)', color: '#121a1e' },
  ],
};

/**
 * `<html>`/`<body>` for one locale. Each locale has its own root layout
 * (`app/(tr)/layout.tsx`, `app/en/layout.tsx`) so `lang` is correct in the
 * server-rendered HTML.
 */
export function RootShell({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  const t = getDictionary(locale);
  return (
    <html lang={localeTags[locale]} className={inter.variable}>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <a
          href="#main"
          className="sr-only z-[60] rounded-lg bg-primary px-4 py-3 font-semibold text-on-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          {t.common.skipToContent}
        </a>
        <SiteHeader locale={locale} />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>
        <SiteFooter locale={locale} />
        <CookieBanner locale={locale} />
        <AnalyticsProvider />
      </body>
    </html>
  );
}
