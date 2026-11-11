/**
 * Data-driven Turkish copy for programmatic city / city+type pages.
 * Kept separate from components so it can be unit-tested and localised.
 */
import { VENUE_TYPE_GUIDES } from '@/content/venue-type-guides';
import { getDictionary } from '@/i18n';
import { formatRating } from './format';
import { averageOf } from './ratings';
import { turkishLocative } from './text';
import type { City, WebVenueSummary } from './types';
import { AGE_RANGES, AGE_RANGE_KEYS, SEO_VENUE_TYPES, type SeoVenueType } from './venue-meta';

const t = getDictionary('tr');

/** "A", "A ve B", "A, B ve C" */
export function joinTurkish(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ve ${items[items.length - 1]}`;
}

export function countByType(venues: WebVenueSummary[]): { type: SeoVenueType; count: number }[] {
  return SEO_VENUE_TYPES.map((type) => ({ type, count: venues.filter((v) => v.venueType === type).length })).filter(
    (entry) => entry.count > 0,
  );
}

export function countByAge(venues: WebVenueSummary[]) {
  return AGE_RANGE_KEYS.map((key) => {
    const { age } = AGE_RANGES[key];
    return { key, count: venues.filter((v) => v.ageMin <= age && v.ageMax >= age).length };
  });
}

function topRated(venues: WebVenueSummary[], n: number): WebVenueSummary[] {
  return [...venues]
    .filter((v) => v.averageRating !== null && v.reviewCount > 0)
    .sort((a, b) => (b.averageRating ?? 0) - (a.averageRating ?? 0) || b.reviewCount - a.reviewCount)
    .slice(0, n);
}

export function cityIntro(city: City, venues: WebVenueSummary[], total: number): string {
  const loc = turkishLocative(city.name);
  if (total === 0) {
    return `${loc} henüz listelenen çocuk dostu mekan yok. Mekanları tek tek ziyaret ederek ve ebeveyn geri bildirimleriyle doğrulayarak ekliyoruz; bu sayfa yeni mekanlarla güncellenecek.`;
  }
  const types = countByType(venues)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4)
    .map(({ type, count }) => `${count} ${t.venueTypes[type].toLocaleLowerCase('tr-TR')}`);
  const avg = averageOf(venues.map((v) => v.averageRating));
  const ratingSentence = avg !== null ? ` Ebeveynlerin bu mekanlara verdiği ortalama puan 5 üzerinden ${formatRating(avg)}.` : '';
  return `${loc} çocuğunuzla gidebileceğiniz ${total} mekanı bir araya getirdik${types.length ? `: ${joinTurkish(types)} ve daha fazlası` : ''}. Her mekan için yaş uygunluğunu, fiyat aralığını, WC ve bebek bakım odası gibi olanakları ve gerçek ebeveyn yorumlarını görebilirsiniz.${ratingSentence}`;
}

export function cityFaqs(city: City, venues: WebVenueSummary[]) {
  const loc = turkishLocative(city.name);
  const names = (list: WebVenueSummary[]) => joinTurkish(list.slice(0, 3).map((v) => v.name));
  const free = venues.filter((v) => v.priceRange === 'free');
  const babies = venues.filter((v) => v.ageMin <= 1);
  const indoor = venues.filter((v) => v.isIndoor);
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

export function typeIntro(city: City, type: SeoVenueType, venues: WebVenueSummary[]): string {
  const guide = VENUE_TYPE_GUIDES[type];
  const loc = turkishLocative(city.name);
  if (venues.length === 0) {
    return `${guide.intro} ${loc} bu kategoride henüz listelenen mekan yok; aşağıdaki diğer kategorilere göz atabilirsiniz.`;
  }
  const avg = averageOf(venues.map((v) => v.averageRating));
  const free = venues.filter((v) => v.priceRange === 'free').length;
  const parts = [`${loc} şu anda ${venues.length} mekan listeleniyor`];
  if (avg !== null) parts.push(`ebeveyn puanı ortalaması 5 üzerinden ${formatRating(avg)}`);
  if (free > 0) parts.push(`${free} tanesi ücretsiz`);
  return `${guide.intro} ${parts.join('; ')}.`;
}

export function typeFaqs(city: City, type: SeoVenueType, venues: WebVenueSummary[]) {
  const guide = VENUE_TYPE_GUIDES[type];
  const loc = turkishLocative(city.name);
  const best = topRated(venues, 3);
  const dataFaqs =
    best.length > 0
      ? [
          {
            question: `${loc} en beğenilen ${guide.plural} hangileri?`,
            answer: `Ebeveyn puanlarına göre öne çıkanlar: ${joinTurkish(
              best.map((v) => `${v.name} (${formatRating(v.averageRating ?? 0)})`),
            )}. Sıralama yalnızca yayımlanmış yorumlara dayanır.`,
          },
        ]
      : [];
  return [...dataFaqs, ...guide.faqs];
}
