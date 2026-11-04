export interface AuthenticatedUser {
  /** Supabase `sub` claim — also the primary key of `users.id`. */
  id: string;
  email?: string;
  role?: string;
}
