import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Server-side Supabase client authenticated with the service role key.
 * Used for privileged operations only: deleting auth users and minting signed
 * Storage upload URLs. The key comes from SUPABASE_SERVICE_ROLE_KEY and must
 * never reach a client.
 */
@Injectable()
export class SupabaseAdminService {
  private readonly logger = new Logger(SupabaseAdminService.name);
  private client: SupabaseClient | null = null;

  /** Throws 503 when SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are missing. */
  getClient(): SupabaseClient {
    if (this.client) return this.client;

    const url = process.env.SUPABASE_URL?.replace(/\/$/, '');
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      throw new ServiceUnavailableException({
        message: 'Supabase service role is not configured on this server.',
        error: 'Service Unavailable',
        code: 'supabase_unavailable',
      });
    }

    this.client = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    return this.client;
  }

  /**
   * Best-effort deletion of the Supabase auth identity. Never throws: callers
   * have already finished their own work (row deleted / soft-deleted) and the
   * identity can be removed later by the deletion_requests purge job.
   * Returns true when the auth user is gone (deleted now or did not exist).
   */
  async deleteAuthUser(userId: string): Promise<boolean> {
    try {
      const { error } = await this.getClient().auth.admin.deleteUser(userId);
      if (!error) return true;
      if (error.status === 404) return true;
      this.logger.warn(`Could not delete Supabase auth user ${userId}: ${error.message}`);
      return false;
    } catch (error) {
      this.logger.warn(
        `Could not delete Supabase auth user ${userId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }
  }
}
