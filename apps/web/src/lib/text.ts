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

const BACK_VOWELS = 'aıou';
const FRONT_VOWELS = 'eiöü';
const HARD_CONSONANTS = 'fstkçşhp';

/**
 * Turkish locative suffix with an apostrophe for proper nouns:
 * İstanbul → İstanbul'da, İzmir → İzmir'de, Bursa → Bursa'da, Kars → Kars'ta.
 */
export function turkishLocative(name: string): string {
  const lower = name.toLocaleLowerCase('tr-TR');
  let vowel = '';
  for (let i = lower.length - 1; i >= 0; i -= 1) {
    const ch = lower[i];
    if (BACK_VOWELS.includes(ch) || FRONT_VOWELS.includes(ch)) {
      vowel = ch;
      break;
    }
  }
  const harmony = BACK_VOWELS.includes(vowel) ? 'a' : 'e';
  const last = lower[lower.length - 1] ?? '';
  const consonant = HARD_CONSONANTS.includes(last) ? 't' : 'd';
  return `${name}'${consonant}${harmony}`;
}
