/**
 * The password policy the server enforces (Supabase Auth:
 * `minimum_password_length = 8`, `password_requirements = "lower_upper_letters_digits"`).
 * GoTrue only counts ASCII letters and digits, so `ş` or `İ` do not satisfy the
 * lowercase/uppercase rules there; the checks below mirror that exactly so the
 * client never accepts a password the server will reject as `weak_password`.
 */
export const MIN_PASSWORD_LENGTH = 8;

export type PasswordRule = 'length' | 'lower' | 'upper' | 'digit';

export const PASSWORD_RULES: readonly PasswordRule[] = ['length', 'lower', 'upper', 'digit'];

export type PasswordRuleResult = Record<PasswordRule, boolean>;

export function checkPasswordRules(password: string): PasswordRuleResult {
  return {
    length: password.length >= MIN_PASSWORD_LENGTH,
    lower: /[a-z]/.test(password),
    upper: /[A-Z]/.test(password),
    digit: /[0-9]/.test(password),
  };
}

/**
 * Validation error for a non-empty password, or `null` when it meets the policy.
 * Length is reported first because it is the most common miss.
 */
export function passwordRuleError(password: string): 'passwordTooShort' | 'passwordWeak' | null {
  const result = checkPasswordRules(password);
  if (!result.length) return 'passwordTooShort';
  if (!result.lower || !result.upper || !result.digit) return 'passwordWeak';
  return null;
}
