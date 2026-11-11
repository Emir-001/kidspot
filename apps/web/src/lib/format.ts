import { localeTags, type Locale, defaultLocale } from '@/i18n/config';

export function formatRating(value: number, locale: Locale = defaultLocale): string {
  return new Intl.NumberFormat(localeTags[locale], {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatDate(iso: string, locale: Locale = defaultLocale): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(localeTags[locale], {
    year: 'numeric',
    month: 'long',
    timeZone: 'Europe/Istanbul',
  }).format(date);
}

export function formatDistance(meters: number, locale: Locale = defaultLocale): string {
  const nf = new Intl.NumberFormat(localeTags[locale], { maximumFractionDigits: 1 });
  return meters < 1000 ? `${Math.round(meters)} m` : `${nf.format(meters / 1000)} km`;
}

/** "Semt, Şehir" (or just the city) for cards, headers and meta text. */
export function formatPlace(
  venue: { district: string | null; city: string },
  locale: Locale = defaultLocale,
): string {
  const city = locale === 'en' ? venue.city.replace(/İ/g, 'I') : venue.city;
  return [venue.district, city].filter(Boolean).join(', ');
}
