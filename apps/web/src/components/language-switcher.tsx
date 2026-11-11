'use client';

import { usePathname, useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';
import { Languages } from 'lucide-react';
import { getDictionary, type Locale } from '@/i18n';
import { switchLocalePath } from '@/i18n/routes';

/**
 * Links to the same page in the other language. The two locales use
 * different root layouts, so Next.js does a full page load either way. On the
 * explore page the current filters (query string) are carried over.
 */
export function LanguageSwitcher({ locale }: { locale: Locale }) {
  const t = getDictionary(locale).nav;
  const target: Locale = locale === 'tr' ? 'en' : 'tr';
  const router = useRouter();
  const pathname = usePathname() ?? '/';
  const href = switchLocalePath(pathname, target);

  const keepQuery = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    const { search } = window.location;
    if (!search) return;
    event.preventDefault();
    router.push(`${href}${search}`);
  };

  return (
    <a
      href={href}
      hrefLang={t.switchLanguageLang}
      lang={t.switchLanguageLang}
      aria-label={t.switchLanguageLabel}
      onClick={keepQuery}
      className="btn btn-ghost min-w-11 px-2 sm:px-3"
    >
      <Languages className="hidden h-4 w-4 sm:block" aria-hidden="true" />
      <span className="hidden sm:inline">{t.switchLanguage}</span>
      <span className="sm:hidden">{t.switchLanguageLang.toUpperCase()}</span>
    </a>
  );
}
