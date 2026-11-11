/**
 * i18n configuration.
 *
 * Turkish is the default locale and is served without a URL prefix
 * (`/kesfet`). English strings already exist in `dictionaries/en.ts`; once
 * translated routes are added (planned: `/en/...` via an `app/[lang]` segment),
 * add `'en'` to `publishedLocales` and hreflang alternates + sitemap entries
 * will be emitted automatically by `lib/seo.ts`.
 */
export const locales = ['tr', 'en'] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'tr';

/** Locales that have routed, crawlable pages today. */
export const publishedLocales: readonly Locale[] = ['tr'];

/** BCP 47 tags used for `<html lang>`, hreflang and Intl formatting. */
export const localeTags: Record<Locale, string> = {
  tr: 'tr-TR',
  en: 'en',
};

/** Open Graph locale codes. */
export const ogLocales: Record<Locale, string> = {
  tr: 'tr_TR',
  en: 'en_US',
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (locales as readonly string[]).includes(value);
}
