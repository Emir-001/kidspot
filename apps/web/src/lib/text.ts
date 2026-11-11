const TR_MAP: Record<string, string> = {
  ç: 'c', Ç: 'c', ğ: 'g', Ğ: 'g', ı: 'i', I: 'i', İ: 'i', ö: 'o', Ö: 'o', ş: 's', Ş: 's', ü: 'u', Ü: 'u',
  â: 'a', Â: 'a', î: 'i', Î: 'i', û: 'u', Û: 'u',
};

/** URL-safe, Turkish-aware slug: `Minik Kâşifler İzmir` → `minik-kasifler-izmir`. */
export function slugify(input: string): string {
  return input
    .replace(/[çÇğĞıIİöÖşŞüÜâÂîÎûÛ]/g, (ch) => TR_MAP[ch] ?? ch)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Case- and diacritic-insensitive comparison key for Turkish text search. */
export function searchKey(input: string): string {
  return slugify(input).replace(/-/g, ' ');
}

const BACK_VOWELS = 'aıouâû';
const FRONT_VOWELS = 'eiöüî';
const HARD_CONSONANTS = 'fstkçşhp';

/**
 * Turkish locative suffix with an apostrophe for proper nouns:
 * İstanbul → İstanbul'da, İzmir → İzmir'de, Bursa → Bursa'da, Kars → Kars'ta.
 *
 * Lower-casing uses the Turkish locale so that `I` → `ı` and `İ` → `i`
 * ("Istanbul" and "İstanbul" both resolve to a back vowel `u`). Only the last
 * vowel (harmony) and the last letter (consonant assimilation) matter.
 */
export function turkishLocative(name: string): string {
  const trimmed = name.trim();
  const lower = trimmed.toLocaleLowerCase('tr-TR').replace(/[^\p{L}]+$/u, '');
  if (lower === '') return trimmed;
  let vowel = 'e';
  for (let i = lower.length - 1; i >= 0; i -= 1) {
    const ch = lower[i];
    if (BACK_VOWELS.includes(ch) || FRONT_VOWELS.includes(ch)) {
      vowel = ch;
      break;
    }
  }
  const harmony = BACK_VOWELS.includes(vowel) ? 'a' : 'e';
  const last = lower[lower.length - 1];
  const consonant = HARD_CONSONANTS.includes(last) ? 't' : 'd';
  return `${trimmed}'${consonant}${harmony}`;
}

/**
 * City name for display. Turkish keeps the API spelling ("İstanbul"); English
 * uses the conventional exonym without the dotted capital ("Istanbul", "Izmir").
 */
export function cityDisplayName(name: string, locale: 'tr' | 'en'): string {
  return locale === 'en' ? name.replace(/İ/g, 'I') : name;
}
