/**
 * Localised URL builders. Turkish (default) is unprefixed with Turkish slugs;
 * English lives under `/en` with English slugs:
 *
 *   tr: /  /kesfet  /mekan/{slug}  /{city}  /{city}/{tr-type-slug}
 *   en: /en  /en/explore  /en/venue/{slug}  /en/{city}  /en/{city}/{en-type-slug}
 *
 * Legal pages exist in Turkish only; both locales link to them.
 */
import { seoSlugForVenueType, venueTypeFromSeoSlug, type SeoVenueType } from '@/lib/venue-meta';
import { defaultLocale, type Locale } from './config';

interface LocaleRouteConfig {
  prefix: string;
  exploreSegment: string;
  venueSegment: string;
  /** In-page anchors on the home page. */
  anchors: { cities: string; earlyAccess: string };
}

const CONFIG: Record<Locale, LocaleRouteConfig> = {
  tr: {
    prefix: '',
    exploreSegment: 'kesfet',
    venueSegment: 'mekan',
    anchors: { cities: 'sehirler', earlyAccess: 'erken-erisim' },
  },
  en: {
    prefix: '/en',
    exploreSegment: 'explore',
    venueSegment: 'venue',
    anchors: { cities: 'cities', earlyAccess: 'early-access' },
  },
};

const TR_ONLY_PAGES = new Set(['/gizlilik', '/kullanim-kosullari']);

export interface LocaleRoutes {
  home: string;
  explore: string;
  venue: (slug: string) => string;
  city: (citySlug: string) => string;
  cityType: (citySlug: string, type: SeoVenueType) => string;
  privacy: string;
  terms: string;
  /** `#id` targets on the home page. */
  anchors: LocaleRouteConfig['anchors'];
  citiesSection: string;
  earlyAccessSection: string;
}

function build(locale: Locale): LocaleRoutes {
  const { prefix, exploreSegment, venueSegment, anchors } = CONFIG[locale];
  const home = prefix || '/';
  const homeAnchor = (id: string) => `${home}#${id}`;
  return {
    home,
    explore: `${prefix}/${exploreSegment}`,
    venue: (slug) => `${prefix}/${venueSegment}/${slug}`,
    city: (citySlug) => `${prefix}/${citySlug}`,
    cityType: (citySlug, type) => `${prefix}/${citySlug}/${seoSlugForVenueType(type, locale)}`,
    privacy: '/gizlilik',
    terms: '/kullanim-kosullari',
    anchors,
    citiesSection: homeAnchor(anchors.cities),
    earlyAccessSection: homeAnchor(anchors.earlyAccess),
  };
}

const ROUTES: Record<Locale, LocaleRoutes> = { tr: build('tr'), en: build('en') };

export function routes(locale: Locale = defaultLocale): LocaleRoutes {
  return ROUTES[locale];
}

/** Locale a pathname belongs to. */
export function localeOfPath(pathname: string): Locale {
  return pathname === '/en' || pathname.startsWith('/en/') ? 'en' : 'tr';
}

/**
 * The equivalent page in `target` for a pathname (no query/hash). Pages that
 * exist in one language only map to the target home page.
 */
export function switchLocalePath(pathname: string, target: Locale): string {
  const source = localeOfPath(pathname);
  const to = ROUTES[target];
  if (source === target) return pathname;
  const rest = source === 'en' ? pathname.slice(3) || '/' : pathname;
  if (TR_ONLY_PAGES.has(rest)) return to.home;

  const from = CONFIG[source];
  const segments = rest.split('/').filter(Boolean).map(decodeURIComponent);
  if (segments.length === 0) return to.home;
  if (segments.length === 1 && segments[0] === from.exploreSegment) return to.explore;
  if (segments.length === 2 && segments[0] === from.venueSegment) return to.venue(encodeURIComponent(segments[1]));
  if (segments.length === 1) return to.city(encodeURIComponent(segments[0]));
  if (segments.length === 2) {
    const type = venueTypeFromSeoSlug(segments[1], source);
    return type ? to.cityType(encodeURIComponent(segments[0]), type) : to.city(encodeURIComponent(segments[0]));
  }
  return to.home;
}
