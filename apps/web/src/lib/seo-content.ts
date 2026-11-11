/**
 * Data-driven copy for programmatic city / city+type pages, in Turkish and
 * English. Kept separate from components so it can be unit-tested.
 */
import { getVenueTypeGuides } from '@/content/venue-type-guides';
import { getDictionary, type Locale } from '@/i18n';
import { formatRating } from './format';
import { averageOf } from './ratings';
import { cityDisplayName, turkishLocative } from './text';
import type { City, WebVenueSummary } from './types';
import { AGE_RANGE_KEYS, SEO_VENUE_TYPES, ageRangeOverlaps, type SeoVenueType } from './venue-meta';

export interface Faq {
  question: string;
  answer: string;
}

/** "A", "A ve B", "A, B ve C" */
export function joinTurkish(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ve ${items[items.length - 1]}`;
}

/** "A", "A and B", "A, B and C" */
export function joinEnglish(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function countByType(venues: WebVenueSummary[]): { type: SeoVenueType; count: number }[] {
  return SEO_VENUE_TYPES.map((type) => ({ type, count: venues.filter((v) => v.venueType === type).length })).filter(
    (entry) => entry.count > 0,
  );
}

/** Venues per age band, using the same overlap rule as the explore filter. */
export function countByAge(venues: WebVenueSummary[]) {
  return AGE_RANGE_KEYS.map((key) => ({ key, count: venues.filter((v) => ageRangeOverlaps(key, v)).length }));
}

function topRated(venues: WebVenueSummary[], n: number): WebVenueSummary[] {
  return [...venues]
    .filter((v) => v.averageRating !== null && v.reviewCount > 0)
    .sort((a, b) => (b.averageRating ?? 0) - (a.averageRating ?? 0) || b.reviewCount - a.reviewCount)
    .slice(0, n);
}

const isFree = (v: WebVenueSummary) => v.priceRange === 'free';
const forBabies = (v: WebVenueSummary) => ageRangeOverlaps('0-2', v);
const isIndoor = (v: WebVenueSummary) => v.isIndoor;

export function cityIntro(city: City, venues: WebVenueSummary[], total: number, locale: Locale = 'tr'): string {
  const t = getDictionary(locale);
  const avg = averageOf(venues.map((v) => v.averageRating));
  const typeCounts = countByType(venues)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  if (locale === 'en') {
    const name = cityDisplayName(city.name, 'en');
    if (total === 0) {
      return `There are no kid-friendly places listed in ${name} yet. We add venues one by one, checked against parent feedback, and this page will be updated as new places arrive.`;
    }
    const types = typeCounts.map(({ type, count }) => `${count} ${t.venueTypes[type].toLowerCase()}`);
    const rating = avg !== null ? ` Parents rate these places ${formatRating(avg, 'en')} out of 5 on average.` : '';
    return `We have gathered ${total} places in ${name} to visit with your child${types.length ? `: ${joinEnglish(types)} and more` : ''}. For each one you can see the suitable ages, price range, facilities such as toilets and baby changing rooms, and real parent reviews.${rating}`;
  }

  const loc = turkishLocative(city.name);
  if (total === 0) {
    return `${loc} henüz listelenen çocuk dostu mekan yok. Mekanları tek tek ziyaret ederek ve ebeveyn geri bildirimleriyle doğrulayarak ekliyoruz; bu sayfa yeni mekanlarla güncellenecek.`;
  }
  const types = typeCounts.map(({ type, count }) => `${count} ${t.venueTypes[type].toLocaleLowerCase('tr-TR')}`);
  const ratingSentence =
    avg !== null ? ` Ebeveynlerin bu mekanlara verdiği ortalama puan 5 üzerinden ${formatRating(avg)}.` : '';
  return `${loc} çocuğunuzla gidebileceğiniz ${total} mekanı bir araya getirdik${types.length ? `: ${joinTurkish(types)} ve daha fazlası` : ''}. Her mekan için yaş uygunluğunu, fiyat aralığını, WC ve bebek bakım odası gibi olanakları ve gerçek ebeveyn yorumlarını görebilirsiniz.${ratingSentence}`;
}

export function cityFaqs(city: City, venues: WebVenueSummary[], locale: Locale = 'tr'): Faq[] {
  const free = venues.filter(isFree);
  const babies = venues.filter(forBabies);
  const indoor = venues.filter(isIndoor);

  if (locale === 'en') {
    const name = cityDisplayName(city.name, 'en');
    const names = (list: WebVenueSummary[]) => joinEnglish(list.slice(0, 3).map((v) => v.name));
    return [
      {
        question: `Are there free things to do with kids in ${name}?`,
        answer:
          free.length > 0
            ? `Yes. KidSpot lists ${free.length} free ${free.length === 1 ? 'place' : 'places'} in ${name}, for example ${names(free)}. Choose “Free” in the price filter on the Explore page to see them all.`
            : `There are no free places listed in ${name} at the moment. This page is updated as new venues are added.`,
      },
      {
        question: `Which places in ${name} suit babies (ages 0–2)?`,
        answer:
          babies.length > 0
            ? `${babies.length} ${babies.length === 1 ? 'place is' : 'places are'} marked as suitable for ages 0–2, for example ${names(babies)}. Baby changing information is in the Facilities section of each venue page.`
            : `There are no places marked for ages 0–2 in ${name} at the moment.`,
      },
      {
        question: `Where can I take children in ${name} when it rains?`,
        answer:
          indoor.length > 0
            ? `${indoor.length} ${indoor.length === 1 ? 'place has' : 'places have'} an indoor area, for example ${names(indoor)}. Indoor play areas, museums and cafés are good choices in bad weather.`
            : `No places with an indoor area are listed in ${name} at the moment.`,
      },
      {
        question: 'How are KidSpot ratings calculated?',
        answer:
          'The overall rating is the average of published reviews from parents who visited. Cleanliness, fun and safety are rated separately. Ratings cannot be bought.',
      },
    ];
  }

  const loc = turkishLocative(city.name);
  const names = (list: WebVenueSummary[]) => joinTurkish(list.slice(0, 3).map((v) => v.name));
  return [
    {
      question: `${loc} ücretsiz çocuk aktiviteleri var mı?`,
      answer:
        free.length > 0
          ? `Evet. KidSpot'ta ${loc} ${free.length} ücretsiz mekan listeleniyor; örneğin ${names(free)}. Keşfet sayfasında fiyat filtresini “Ücretsiz” seçerek tamamını görebilirsiniz.`
          : `Şu anda ${loc} listelenen ücretsiz mekan bulunmuyor. Yeni mekanlar eklendikçe bu sayfa güncellenir.`,
    },
    {
      question: `${loc} bebekler (0–2 yaş) için hangi mekanlar uygun?`,
      answer:
        babies.length > 0
          ? `${babies.length} mekan 0–2 yaş için uygun olarak işaretlenmiş; örneğin ${names(babies)}. Bebek bakım odası bilgisini her mekanın “Olanaklar” bölümünde bulabilirsiniz.`
          : `Şu anda ${loc} 0–2 yaş için işaretlenmiş mekan bulunmuyor.`,
    },
    {
      question: `Yağmurlu havada ${loc} çocukla nereye gidilir?`,
      answer:
        indoor.length > 0
          ? `Kapalı alanı olan ${indoor.length} mekan var; örneğin ${names(indoor)}. Kapalı oyun alanları, müzeler ve kafeler kötü havada iyi birer alternatif.`
          : `Şu anda ${loc} kapalı alanı olan mekan listelenmiyor.`,
    },
    {
      question: 'KidSpot’taki puanlar nasıl hesaplanıyor?',
      answer:
        'Genel puan, mekanı ziyaret eden ebeveynlerin yayımlanmış yorumlarının ortalamasıdır. Temizlik, eğlence ve güvenlik ayrıca puanlanır. Puanlar reklam karşılığında değiştirilemez.',
    },
  ];
}

/** "İstanbul'da çocuk dostu restoranlar" / "Kid-friendly restaurants in Istanbul". */
export function typeHeading(city: City, type: SeoVenueType, locale: Locale = 'tr'): string {
  const guide = getVenueTypeGuides(locale)[type];
  if (locale === 'en') {
    const plural = guide.plural.charAt(0).toUpperCase() + guide.plural.slice(1);
    return `${plural} in ${cityDisplayName(city.name, 'en')}`;
  }
  return `${turkishLocative(city.name)} ${guide.plural}`;
}

export function typeIntro(city: City, type: SeoVenueType, venues: WebVenueSummary[], locale: Locale = 'tr'): string {
  const guide = getVenueTypeGuides(locale)[type];
  const avg = averageOf(venues.map((v) => v.averageRating));
  const free = venues.filter(isFree).length;

  if (locale === 'en') {
    const name = cityDisplayName(city.name, 'en');
    if (venues.length === 0) {
      return `${guide.intro} There are no places in this category in ${name} yet; take a look at the other categories below.`;
    }
    const parts = [`${venues.length} ${venues.length === 1 ? 'place is' : 'places are'} currently listed in ${name}`];
    if (avg !== null) parts.push(`the average parent rating is ${formatRating(avg, 'en')} out of 5`);
    if (free > 0) parts.push(`${free} ${free === 1 ? 'is' : 'are'} free`);
    return `${guide.intro} ${parts.join('; ')}.`;
  }

  const loc = turkishLocative(city.name);
  if (venues.length === 0) {
    return `${guide.intro} ${loc} bu kategoride henüz listelenen mekan yok; aşağıdaki diğer kategorilere göz atabilirsiniz.`;
  }
  const parts = [`${loc} şu anda ${venues.length} mekan listeleniyor`];
  if (avg !== null) parts.push(`ebeveyn puanı ortalaması 5 üzerinden ${formatRating(avg)}`);
  if (free > 0) parts.push(`${free} tanesi ücretsiz`);
  return `${guide.intro} ${parts.join('; ')}.`;
}

export function typeFaqs(city: City, type: SeoVenueType, venues: WebVenueSummary[], locale: Locale = 'tr'): Faq[] {
  const guide = getVenueTypeGuides(locale)[type];
  const best = topRated(venues, 3);
  if (best.length === 0) return guide.faqs;

  const scored = best.map((v) => `${v.name} (${formatRating(v.averageRating ?? 0, locale)})`);
  const dataFaq: Faq =
    locale === 'en'
      ? {
          question: `Which ${guide.plural} in ${cityDisplayName(city.name, 'en')} do parents rate highest?`,
          answer: `Based on parent ratings: ${joinEnglish(scored)}. The ranking is based on published reviews only.`,
        }
      : {
          question: `${turkishLocative(city.name)} en beğenilen ${guide.plural} hangileri?`,
          answer: `Ebeveyn puanlarına göre öne çıkanlar: ${joinTurkish(scored)}. Sıralama yalnızca yayımlanmış yorumlara dayanır.`,
        };
  return [dataFaq, ...guide.faqs];
}
