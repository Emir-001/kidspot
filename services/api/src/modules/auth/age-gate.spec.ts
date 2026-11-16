import { ageFromBirthYear, isOldEnough, isPlausibleBirthYear, MIN_USER_AGE } from './age-gate';

describe('age gate (year-based, 18+)', () => {
  const now = new Date('2026-11-17T12:00:00Z');

  it('minimum yaş 18', () => {
    expect(MIN_USER_AGE).toBe(18);
  });

  it('yaşı yıl farkı olarak hesaplar', () => {
    expect(ageFromBirthYear(1996, now)).toBe(30);
    expect(ageFromBirthYear(2008, now)).toBe(18);
  });

  it('bu yıl 18 olan (2008) kabul edilir', () => {
    expect(isOldEnough(2008, now)).toBe(true);
  });

  it('bu yıl 17 olan (2009) reddedilir', () => {
    expect(isOldEnough(2009, now)).toBe(false);
  });

  it('yıl sınırı UTC ile belirlenir: 1 Ocak 00:00 UTC itibarıyla bir sonraki doğum yılı kabul edilir', () => {
    expect(isOldEnough(2009, new Date('2026-12-31T23:59:59Z'))).toBe(false);
    expect(isOldEnough(2009, new Date('2027-01-01T00:00:00Z'))).toBe(true);
  });

  it('gelecekteki doğum yılı makul değildir', () => {
    expect(isPlausibleBirthYear(2026, now)).toBe(true);
    expect(isPlausibleBirthYear(2027, now)).toBe(false);
  });
});
