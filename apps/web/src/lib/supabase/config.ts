/**
 * Supabase Auth settings. Both values are public (embedded at build time).
 * When either is missing the site still works; sign-in/sign-up/review entry
 * points fall back to a "coming soon" state.
 */
export const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
export const SUPABASE_ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured = SUPABASE_URL !== '' && SUPABASE_ANON_KEY !== '';
