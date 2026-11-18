/**
 * Social sign-in providers switched on for this deployment. Driven by the
 * public env `NEXT_PUBLIC_AUTH_PROVIDERS` (e.g. `google,apple`); empty or
 * unset (the default) hides every social button. The matching provider must
 * also be enabled in Supabase (see docs/AUTH-PROVIDERS.md).
 */
export const OAUTH_PROVIDERS = ['google', 'apple'] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export function parseAuthProviders(raw: string | undefined | null): OAuthProvider[] {
  const wanted = new Set((raw ?? '').split(',').map((value) => value.trim().toLowerCase()));
  return OAUTH_PROVIDERS.filter((provider) => wanted.has(provider));
}

/** Read at call time; Next inlines the literal `process.env.NEXT_PUBLIC_*` in client bundles. */
export function enabledAuthProviders(): OAuthProvider[] {
  return parseAuthProviders(process.env.NEXT_PUBLIC_AUTH_PROVIDERS);
}
