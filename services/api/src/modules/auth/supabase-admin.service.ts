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
   * Best-effort removal of every object under `<userId>/` in `bucket`
   * (layout `<userId>/<venueId>/<file>`, see review-photo-url.ts), including
   * uploads never attached to a review. Never throws; returns false on any
   * failure so the deletion_requests purge job can retry.
   */
  async deleteUserFolder(bucket: string, userId: string): Promise<boolean> {
    try {
      const storage = this.getClient().storage.from(bucket);
      const paths: string[] = [];
      const pending = [userId];
      while (pending.length > 0) {
        const prefix = pending.pop() as string;
        for (let offset = 0; ; offset += 1000) {
          const { data, error } = await storage.list(prefix, { limit: 1000, offset });
          if (error) throw error;
          for (const item of data) {
            // Folders come back without an id.
            if (item.id) paths.push(`${prefix}/${item.name}`);
            else pending.push(`${prefix}/${item.name}`);
          }
          if (data.length < 1000) break;
        }
      }
      for (let i = 0; i < paths.length; i += 1000) {
        const { error } = await storage.remove(paths.slice(i, i + 1000));
        if (error) throw error;
      }
      return true;
    } catch (error) {
      this.logger.warn(
        `Could not delete ${bucket}/${userId}/ objects: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }
  }

  /**
   * Best-effort removal of specific objects in `bucket`. Never throws; failures
   * are logged and reported as false (the object just stays orphaned).
   */
  async removeObjects(bucket: string, paths: string[]): Promise<boolean> {
    if (paths.length === 0) return true;
    try {
      const { error } = await this.getClient().storage.from(bucket).remove(paths);
      if (error) throw error;
      return true;
    } catch (error) {
      this.logger.warn(
        `Could not delete ${paths.length} object(s) from ${bucket}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }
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
