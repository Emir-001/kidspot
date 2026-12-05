import { afterEach, describe, expect, it } from 'vitest';
import {
  birthYearOptions,
  buildSyncBody,
  clearPendingSignUp,
  isOldEnough,
  passwordStrength,
  POLICY_VERSION,
  readPendingSignUp,
  savePendingSignUp,
  validateConsents,
  validateSignUp,
  type SignUpValues,
} from './signup';

const VALID: SignUpValues = {
  email: 'ebeveyn@ornek.com',
  password: 'guclu-Sifre-42',
  displayName: 'Ayşe',
  birthYear: '1990',
  acceptTerms: true,
  acceptPrivacy: true,
  marketingOptIn: false,
};

describe('isOldEnough (18+, birth year only, worst case like the API)', () => {
  it('accepts birth years that are certainly 18+ (2007 and earlier in 2026)', () => {
    expect(isOldEnough(2007, 2026)).toBe(true);
    expect(isOldEnough(1950, 2026)).toBe(true);
  });

  it('refuses a year whose holders may still be 17 (2008 in 2026) and younger', () => {
    expect(isOldEnough(2008, 2026)).toBe(false);
    expect(isOldEnough(2016, 2026)).toBe(false);
    expect(isOldEnough(2008, 2027)).toBe(true);
  });
});

describe('birthYearOptions', () => {
  it('lists years from age 10 to 100, newest first, including under-18 years', () => {
    const years = birthYearOptions(2026);
    expect(years[0]).toBe(2016);
    expect(years.at(-1)).toBe(1926);
    expect(years).toContain(2010);
  });
});

describe('validateSignUp', () => {
  it('passes a complete form', () => {
    expect(validateSignUp(VALID)).toEqual({});
  });

  it('requires both consents separately', () => {
    expect(validateSignUp({ ...VALID, acceptTerms: false })).toEqual({ acceptTerms: 'termsRequired' });
    expect(validateSignUp({ ...VALID, acceptPrivacy: false })).toEqual({ acceptPrivacy: 'privacyRequired' });
    expect(validateSignUp({ ...VALID, acceptTerms: false, acceptPrivacy: false })).toEqual({
      acceptTerms: 'termsRequired',
      acceptPrivacy: 'privacyRequired',
    });
  });

  it('does not require marketing consent', () => {
    expect(validateSignUp({ ...VALID, marketingOptIn: false })).toEqual({});
  });

  it('requires a birth year', () => {
    expect(validateSignUp({ ...VALID, birthYear: '' })).toEqual({ birthYear: 'birthYearRequired' });
    expect(validateSignUp({ ...VALID, birthYear: 'abcd' })).toEqual({ birthYear: 'birthYearRequired' });
  });

  it('checks email and password', () => {
    expect(validateSignUp({ ...VALID, email: '' }).email).toBe('emailRequired');
    expect(validateSignUp({ ...VALID, email: 'ebeveyn@ornek' }).email).toBe('emailInvalid');
    expect(validateSignUp({ ...VALID, password: '' }).password).toBe('passwordRequired');
    expect(validateSignUp({ ...VALID, password: 'kisa12' }).password).toBe('passwordTooShort');
  });

  it('limits the display name length', () => {
    expect(validateConsents({ ...VALID, displayName: 'x'.repeat(41) }).displayName).toBe('displayNameTooLong');
  });
});

describe('passwordStrength', () => {
  it('rates short or single-class passwords as weak', () => {
    expect(passwordStrength('abc')).toBe('weak');
    expect(passwordStrength('aaaaaaaaaa')).toBe('weak');
    // Mixed but missing what the server requires (uppercase, digit): still weak.
    expect(passwordStrength('abcdefg!x')).toBe('weak');
  });

  it('rates mixed passwords higher', () => {
    expect(passwordStrength('Abcdefg1')).toBe('medium');
    expect(passwordStrength('Uzun-Sifre-2026')).toBe('strong');
  });
});

describe('buildSyncBody', () => {
  it('builds the /auth/sync body with the policy version and trimmed name', () => {
    expect(buildSyncBody({ ...VALID, displayName: '  Ayşe  ', marketingOptIn: true }, 'tr')).toEqual({
      birthYear: 1990,
      displayName: 'Ayşe',
      locale: 'tr',
      acceptTerms: true,
      acceptPrivacy: true,
      marketingOptIn: true,
      policyVersion: POLICY_VERSION,
    });
  });

  it('omits an empty display name', () => {
    expect(buildSyncBody({ ...VALID, displayName: ' ' }, 'en')).not.toHaveProperty('displayName');
  });
});

describe('pending sign-up storage', () => {
  afterEach(() => clearPendingSignUp());

  it('returns the saved body only for the same email', () => {
    const body = buildSyncBody(VALID, 'tr');
    savePendingSignUp('Ebeveyn@Ornek.com', body);
    expect(readPendingSignUp('ebeveyn@ornek.com')).toEqual(body);
    expect(readPendingSignUp('baska@ornek.com')).toBeNull();
    clearPendingSignUp();
    expect(readPendingSignUp('ebeveyn@ornek.com')).toBeNull();
  });
});
