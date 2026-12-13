/** Upper bound on the number of words turned into prefix terms. */
export const MAX_PREFIX_TERMS = 8;

/** Runs of letters (any script, incl. Turkish ç ğ ı İ ö ş ü), combining marks and digits. */
const WORD = /[\p{L}\p{M}\p{N}]+/gu;

/**
 * Turns free user input into a `to_tsquery('simple', …)` string where every
 * word is a prefix term, ANDed: `"Minik  kaşif!"` → `"Minik:* & kaşif:*"`.
 *
 * Only letter/digit runs survive, so tsquery operators (& | ! : * ( ) < > ' \)
 * can never reach the parser. Case is left alone on purpose: Postgres lowercases
 * query and stored vector with the same `lower()` (İ → i, I → i), whereas JS
 * `toLocaleLowerCase('tr')` would turn I into ı and miss the vector.
 *
 * Returns `null` when nothing searchable is left.
 */
export function toPrefixTsquery(input: string): string | null {
  const words = input.normalize('NFC').match(WORD);
  if (!words) return null;
  return words
    .slice(0, MAX_PREFIX_TERMS)
    .map((word) => `${word}:*`)
    .join(' & ');
}
