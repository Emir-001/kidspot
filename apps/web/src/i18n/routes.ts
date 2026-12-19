/**
 * Localised URL builders. Turkish (default) is unprefixed with Turkish slugs;
 * English lives under `/en` with English slugs:
 *
 *   tr: /  /kesfet  /mekan/{slug}  /{city}  /{city}/{tr-type-slug}
 *   en: /en  /en/explore  /en/venue/{slug}  /en/{city}  /en/{city}/{en-type-slug}
 *
 * Legal pages (privacy, terms) exist in both languages with localised slugs.
 */
import { seoSlugForVenueType, venueTypeFromSeoSlug, type SeoVenueType } from '@/lib/venue-meta';
import { defaultLocale, type Locale } from './config';

interface LocaleRouteConfig {
  prefix: string;
  exploreSegment: string;
  venueSegment: string;
  /** In-page anchors on the home page. */
  anchors: { cities: string; earlyAccess: string };
  /** Account pages (not indexed). */
  pages: {
    signIn: string;
    signUp: string;
    account: string;
    admin: string;
    forgotPassword: string;
    resetPassword: string;
    addVenue: string;
  };
  /** Last segment of a venue's edit page (`/mekan/{slug}/duzenle`). */
  editSegment: string;
  /** Privacy policy / terms of use path segments. */
  legal: { privacy: string; terms: string };
  /** Section ids inside the privacy policy that other pages deep-link to. */
  privacyAnchors: { membership: string; earlyAccess: string; cookies: string };
}

const CONFIG: Record<Locale, LocaleRouteConfig> = {
  tr: {
    prefix: '',
    exploreSegment: 'kesfet',
    venueSegment: 'mekan',
    anchors: { cities: 'sehirler', earlyAccess: 'erken-erisim' },
    pages: {
      signIn: 'giris',
      signUp: 'kayit',
      account: 'hesap',
      admin: 'yonetim',
      forgotPassword: 'sifremi-unuttum',
      resetPassword: 'sifre-yenile',
      addVenue: 'mekan-ekle',
    },
    editSegment: 'duzenle',
    legal: { privacy: 'gizlilik', terms: 'kullanim-kosullari' },
    privacyAnchors: { membership: 'uyelik', earlyAccess: 'erken-erisim', cookies: 'cerezler' },
  },
  en: {
    prefix: '/en',
    exploreSegment: 'explore',
    venueSegment: 'venue',
    anchors: { cities: 'cities', earlyAccess: 'early-access' },
    pages: {
      signIn: 'sign-in',
      signUp: 'sign-up',
      account: 'account',
      admin: 'admin',
      forgotPassword: 'forgot-password',
      resetPassword: 'reset-password',
      addVenue: 'add-venue',
    },
    editSegment: 'edit',
    legal: { privacy: 'privacy', terms: 'terms' },
    privacyAnchors: { membership: 'account-data', earlyAccess: 'early-access', cookies: 'cookies' },
  },
};

export interface LocaleRoutes {
  home: string;
  explore: string;
  venue: (slug: string) => string;
  city: (citySlug: string) => string;
  cityType: (citySlug: string, type: SeoVenueType) => string;
  privacy: string;
  terms: string;
  privacyAnchors: LocaleRouteConfig['privacyAnchors'];
  /** `#id` targets on the home page. */
  anchors: LocaleRouteConfig['anchors'];
  citiesSection: string;
  earlyAccessSection: string;
  signIn: string;
  signUp: string;
  account: string;
  /** Moderation console (not indexed, not in the sitemap). */
  admin: string;
  /** Password reset: request a link / choose a new password (not indexed, no sign-in needed). */
  forgotPassword: string;
  resetPassword: string;
  /** Supabase email-confirmation / magic-link return URL. */
  authCallback: string;
  /** Owner pages (not indexed, sign-in required). */
  addVenue: string;
  venueEdit: (slug: string) => string;
}

function build(locale: Locale): LocaleRoutes {
  const { prefix, exploreSegment, venueSegment, anchors, pages, legal, privacyAnchors, editSegment } = CONFIG[locale];
  const home = prefix || '/';
  const homeAnchor = (id: string) => `${home}#${id}`;
  return {
    home,
    explore: `${prefix}/${exploreSegment}`,
    venue: (slug) => `${prefix}/${venueSegment}/${slug}`,
    city: (citySlug) => `${prefix}/${citySlug}`,
    cityType: (citySlug, type) => `${prefix}/${citySlug}/${seoSlugForVenueType(type, locale)}`,
    privacy: `${prefix}/${legal.privacy}`,
    terms: `${prefix}/${legal.terms}`,
    privacyAnchors,
    anchors,
    citiesSection: homeAnchor(anchors.cities),
    earlyAccessSection: homeAnchor(anchors.earlyAccess),
    signIn: `${prefix}/${pages.signIn}`,
    signUp: `${prefix}/${pages.signUp}`,
    account: `${prefix}/${pages.account}`,
    admin: `${prefix}/${pages.admin}`,
    forgotPassword: `${prefix}/${pages.forgotPassword}`,
    resetPassword: `${prefix}/${pages.resetPassword}`,
    authCallback: `${prefix}/auth/callback`,
    addVenue: `${prefix}/${pages.addVenue}`,
    venueEdit: (slug) => `${prefix}/${venueSegment}/${slug}/${editSegment}`,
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

  const from = CONFIG[source];
  const segments = rest.split('/').filter(Boolean).map(decodeURIComponent);
  if (segments.length === 0) return to.home;
  if (segments.length === 1 && segments[0] === from.exploreSegment) return to.explore;
  const page = (Object.keys(from.pages) as (keyof LocaleRouteConfig['pages'])[]).find(
    (key) => segments.length === 1 && segments[0] === from.pages[key],
  );
  if (page) return to[page];
  if (segments.length === 1 && segments[0] === from.legal.privacy) return to.privacy;
  if (segments.length === 1 && segments[0] === from.legal.terms) return to.terms;
  if (segments.length === 2 && segments[0] === 'auth' && segments[1] === 'callback') return to.authCallback;
  if (segments.length === 2 && segments[0] === from.venueSegment) return to.venue(encodeURIComponent(segments[1]));
  if (segments.length === 3 && segments[0] === from.venueSegment && segments[2] === from.editSegment) {
    return to.venueEdit(encodeURIComponent(segments[1]));
  }
  if (segments.length === 1) return to.city(encodeURIComponent(segments[0]));
  if (segments.length === 2) {
    const type = venueTypeFromSeoSlug(segments[1], source);
    return type ? to.cityType(encodeURIComponent(segments[0]), type) : to.city(encodeURIComponent(segments[0]));
  }
  return to.home;
}
