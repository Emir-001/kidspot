/**
 * Automatic first-pass moderation for review text. Not a classifier: it only
 * holds back reviews that contain contact details / links (spam, off-platform
 * contact) or words from a short TR + EN profanity list. Held reviews land as
 * `pending` for a human; everything else is `published` immediately.
 */

export type ModerationReason = 'link' | 'email' | 'phone' | 'profanity';

export interface ModerationResult {
  status: 'published' | 'pending';
  reasons: ModerationReason[];
}

const URL_PATTERN = /\bhttps?:\/\/|\bwww\./i;
/** Bare domains such as "bit.ly/x" or "ornek.com.tr". */
const DOMAIN_PATTERN =
  /\b[a-z0-9-]{2,}\.(?:com|net|org|info|biz|io|co|me|app|xyz|ly|gl|tr|uk|de|link|site|online|shop)\b/i;
const EMAIL_PATTERN = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i;
/** Digit runs with common separators; counted as a phone number at >= 10 digits. */
const PHONE_CANDIDATE = /\+?\d[\d\s().-]{7,}\d/g;
const MIN_PHONE_DIGITS = 10;

/** Whole-word matches (after lower-casing). */
const PROFANITY_WORDS = new Set([
  // en
  'fuck', 'fucking', 'fucker', 'fucked', 'shit', 'bullshit', 'bitch', 'asshole', 'bastard',
  'cunt', 'dick', 'whore', 'slut', 'motherfucker', 'wtf',
  // tr
  'amk', 'aq', 'mk', 'piç', 'göt', 'götveren', 'şerefsiz', 'yavşak', 'gerizekalı', 'salak',
]);

/** Prefix matches, so Turkish suffixes ("orospunun", "siktirin") are caught too. */
const PROFANITY_STEMS = [
  'fuck', 'motherfuck', 'siktir', 'sikerim', 'sikeyim', 'sikik', 'orospu', 'yarrak', 'yarak',
  'pezevenk', 'kahpe', 'gavat', 'amcık', 'amına', 'ananı', 'ibne',
];

function words(text: string): string[] {
  return text.match(/[\p{L}\p{N}]+/gu) ?? [];
}

function hasPhoneNumber(text: string): boolean {
  for (const match of text.match(PHONE_CANDIDATE) ?? []) {
    if (match.replace(/\D/g, '').length >= MIN_PHONE_DIGITS) return true;
  }
  return false;
}

function hasProfanity(text: string): boolean {
  for (const word of words(text)) {
    // Both casings: Turkish "I" lower-cases to "ı", English "I" to "i".
    for (const lower of new Set([word.toLocaleLowerCase('tr'), word.toLowerCase()])) {
      if (PROFANITY_WORDS.has(lower)) return true;
      if (PROFANITY_STEMS.some((stem) => lower.startsWith(stem))) return true;
    }
  }
  return false;
}

export function moderateReviewText(text: string | null | undefined): ModerationResult {
  const reasons: ModerationReason[] = [];
  if (text) {
    if (URL_PATTERN.test(text) || DOMAIN_PATTERN.test(text)) reasons.push('link');
    if (EMAIL_PATTERN.test(text)) reasons.push('email');
    if (hasPhoneNumber(text)) reasons.push('phone');
    if (hasProfanity(text)) reasons.push('profanity');
  }
  return { status: reasons.length > 0 ? 'pending' : 'published', reasons };
}

export type StoredModerationReason = 'link' | 'contact' | 'profanity';

/** Single reason stored on the review (`reviews.moderation_reason`): link > contact > profanity. */
export function primaryModerationReason(
  reasons: readonly ModerationReason[],
): StoredModerationReason | null {
  if (reasons.includes('link')) return 'link';
  if (reasons.includes('email') || reasons.includes('phone')) return 'contact';
  if (reasons.includes('profanity')) return 'profanity';
  return null;
}
