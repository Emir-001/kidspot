/** Maps Supabase Auth errors onto the form messages in `auth.errors`. */
export type AuthFormError =
  | 'invalidCredentials'
  | 'emailNotConfirmed'
  | 'weakPassword'
  | 'emailInvalid'
  | 'rateLimited'
  | 'network'
  | 'server';

interface AuthErrorLike {
  code?: string;
  status?: number;
  name?: string;
}

export function mapAuthError(error: unknown): AuthFormError {
  const e = (error ?? {}) as AuthErrorLike;
  switch (e.code) {
    case 'invalid_credentials':
      return 'invalidCredentials';
    case 'email_not_confirmed':
      return 'emailNotConfirmed';
    case 'weak_password':
      return 'weakPassword';
    case 'email_address_invalid':
    case 'validation_failed':
      return 'emailInvalid';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'rateLimited';
  }
  if (e.status === 429) return 'rateLimited';
  if (e.name === 'AuthRetryableFetchError' || e.status === 0) return 'network';
  if (e.status === 400 && e.code === undefined) return 'invalidCredentials';
  return 'server';
}
