/** KidSpot accounts are for adults (parents/guardians) only. */
export const MIN_USER_AGE = 18;

/**
 * Only the birth year is collected, so age is year-based: the age the person
 * turns during the current (UTC) calendar year. Someone born in 2008 counts
 * as 18 for all of 2026.
 */
export function ageFromBirthYear(birthYear: number, now: Date = new Date()): number {
  return now.getUTCFullYear() - birthYear;
}

export function isOldEnough(birthYear: number, now: Date = new Date()): boolean {
  return ageFromBirthYear(birthYear, now) >= MIN_USER_AGE;
}

/** A birth year in the future is a client bug or tampering, not an age. */
export function isPlausibleBirthYear(birthYear: number, now: Date = new Date()): boolean {
  return birthYear <= now.getUTCFullYear();
}
