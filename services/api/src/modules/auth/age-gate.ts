/** KidSpot accounts are for adults (parents/guardians) only. */
export const MIN_USER_AGE = 18;

/**
 * Only the birth year is collected, so the exact age is unknown. The gate
 * uses the worst case: the birthday may not have come yet this (UTC) year,
 * so the guaranteed age is `currentYear - birthYear - 1`. In 2026 that means
 * 2007 and earlier pass; 2008 is rejected until 2027.
 */
export function minimumAgeFromBirthYear(birthYear: number, now: Date = new Date()): number {
  return now.getUTCFullYear() - birthYear - 1;
}

export function isOldEnough(birthYear: number, now: Date = new Date()): boolean {
  return minimumAgeFromBirthYear(birthYear, now) >= MIN_USER_AGE;
}

/** A birth year in the future is a client bug or tampering, not an age. */
export function isPlausibleBirthYear(birthYear: number, now: Date = new Date()): boolean {
  return birthYear <= now.getUTCFullYear();
}
