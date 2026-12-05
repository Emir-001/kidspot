import { describe, expect, it } from 'vitest';
import { checkPasswordRules, passwordRuleError } from './password-rules';

describe('checkPasswordRules', () => {
  it('reports every rule separately', () => {
    expect(checkPasswordRules('')).toEqual({ length: false, lower: false, upper: false, digit: false });
    expect(checkPasswordRules('abcdefgh')).toEqual({ length: true, lower: true, upper: false, digit: false });
    expect(checkPasswordRules('ABC1')).toEqual({ length: false, lower: false, upper: true, digit: true });
    expect(checkPasswordRules('Guclu-Sifre-42')).toEqual({ length: true, lower: true, upper: true, digit: true });
  });

  it('counts only ASCII letters, like Supabase Auth does', () => {
    // Turkish letters do not satisfy the server's lower/upper rules.
    expect(checkPasswordRules('şğüöçı')).toMatchObject({ lower: false });
    expect(checkPasswordRules('ŞĞÜÖÇİ')).toMatchObject({ upper: false });
  });
});

describe('passwordRuleError', () => {
  it('reports length first', () => {
    expect(passwordRuleError('Ab1')).toBe('passwordTooShort');
    expect(passwordRuleError('abc')).toBe('passwordTooShort');
  });

  it('requires lowercase, uppercase and a digit once long enough', () => {
    expect(passwordRuleError('alllowercase1')).toBe('passwordWeak');
    expect(passwordRuleError('ALLUPPERCASE1')).toBe('passwordWeak');
    expect(passwordRuleError('NoDigitsHere')).toBe('passwordWeak');
    expect(passwordRuleError('çokgüçlüşifre1A')).toBeNull();
  });

  it('accepts a password that meets the policy', () => {
    expect(passwordRuleError('Uzun-Sifre-2026')).toBeNull();
    expect(passwordRuleError('Abcdefg1')).toBeNull();
  });
});
