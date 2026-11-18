/** Maps Supabase Auth errors onto the form messages in `auth.errors`. */
export type AuthFormError =
  | 'invalidCredentials'
  | 'emailNotConfirmed'
  | 'weakPassword'
  | 'samePassword'
  | 'oauthFailed'
  | 'emailInvalid'
  | 'rateLimited'
  | 'network'
  | 'server'
  /** From `POST /auth/sync`: another profile owns this email / the profile was deleted. */
  | 'emailInUse'
  | 'accountDeleted';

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
    case 'same_password':
      return 'samePassword';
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

/** Message for a failed profile sync / profile load (`AccountErrorKind` from the API). */
export function syncFailure(reason: string): AuthFormError {
  if (reason === 'emailInUse' || reason === 'accountDeleted' || reason === 'rateLimited' || reason === 'network') {
    return reason;
  }
  return 'server';
}
