import { isOldEnough, isPlausibleBirthYear, minimumAgeFromBirthYear, MIN_USER_AGE } from './age-gate';

describe('age gate (birth year only, worst case, 18+)', () => {
  const now = new Date('2026-11-17T12:00:00Z');

  it('minimum yaş 18', () => {
    expect(MIN_USER_AGE).toBe(18);
  });

  it('kesin yaş = yıl farkı - 1 (doğum günü henüz gelmemiş olabilir)', () => {
    expect(minimumAgeFromBirthYear(1996, now)).toBe(29);
    expect(minimumAgeFromBirthYear(2007, now)).toBe(18);
    expect(minimumAgeFromBirthYear(2008, now)).toBe(17);
  });

  it('2026da 2007 doğumlu kabul edilir (kesin 18+)', () => {
    expect(isOldEnough(2007, now)).toBe(true);
  });

  it('2026da 2008 doğumlu reddedilir (17 olabilir)', () => {
    expect(isOldEnough(2008, now)).toBe(false);
  });

  it('2026da 2009 doğumlu reddedilir', () => {
    expect(isOldEnough(2009, now)).toBe(false);
  });

  it('yıl sınırı UTC: 2008 doğumlu 1 Ocak 2027 00:00 UTC itibarıyla kabul edilir', () => {
    expect(isOldEnough(2008, new Date('2026-12-31T23:59:59Z'))).toBe(false);
    expect(isOldEnough(2008, new Date('2027-01-01T00:00:00Z'))).toBe(true);
  });

  it('gelecekteki doğum yılı makul değildir', () => {
    expect(isPlausibleBirthYear(2026, now)).toBe(true);
    expect(isPlausibleBirthYear(2027, now)).toBe(false);
  });
});
