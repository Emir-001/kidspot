import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { CookieBanner } from '@/components/cookie-banner';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { defaultLocale, getDictionary, localeTags, ogLocales } from '@/i18n';
import { SITE_URL } from '@/lib/config';
import { languageAlternates } from '@/lib/seo';
import './globals.css';

const inter = Inter({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-inter',
});

const t = getDictionary(defaultLocale);

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: t.meta.defaultTitle,
    template: `%s | ${t.meta.siteName}`,
  },
  description: t.meta.description,
  applicationName: t.meta.siteName,
  alternates: { canonical: '/', languages: languageAlternates('/') },
  openGraph: {
    type: 'website',
    siteName: t.meta.siteName,
    locale: ogLocales[defaultLocale],
    title: t.meta.defaultTitle,
    description: t.meta.description,
    url: '/',
  },
  twitter: { card: 'summary_large_image' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbf8f3' },
    { media: '(prefers-color-scheme: dark)', color: '#121a1e' },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang={localeTags[defaultLocale]} className={inter.variable}>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <a
          href="#main"
          className="sr-only z-[60] rounded-lg bg-primary px-4 py-3 font-semibold text-on-primary focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          {t.common.skipToContent}
        </a>
        <SiteHeader />
        <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
          {children}
        </main>
        <SiteFooter />
        <CookieBanner />
      </body>
    </html>
  );
}
