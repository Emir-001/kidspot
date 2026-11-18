import { Controller, Get, Logger, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DatabaseService } from '../../database/database.service';

const READINESS_TIMEOUT_MS = 2_000;

type CheckResult = 'ok' | 'fail' | 'skipped';

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly db: DatabaseService) {}

  /** Liveness (also the Docker HEALTHCHECK): does the process answer and reach the DB. */
  @Get()
  async check() {
    const startedAt = Date.now();
    await this.db.query('SELECT 1');
    return {
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      databaseLatencyMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    };
  }

  /** Readiness: DB and, when SUPABASE_URL is set, Supabase Auth. 503 if any dependency fails. */
  @Get('ready')
  async ready(@Res({ passthrough: true }) res: Response) {
    const [database, supabaseAuth] = await Promise.all([this.checkDatabase(), this.checkSupabaseAuth()]);
    const ok = database !== 'fail' && supabaseAuth !== 'fail';
    if (!ok) res.status(503);
    return {
      status: ok ? 'ok' : 'unavailable',
      checks: { database, supabaseAuth },
      timestamp: new Date().toISOString(),
    };
  }

  private async checkDatabase(): Promise<CheckResult> {
    try {
      await withTimeout(this.db.query('SELECT 1'), READINESS_TIMEOUT_MS);
      return 'ok';
    } catch (error) {
      this.logger.warn(`Readiness: database check failed: ${error instanceof Error ? error.message : String(error)}`);
      return 'fail';
    }
  }

  private async checkSupabaseAuth(): Promise<CheckResult> {
    const base = process.env.SUPABASE_URL?.trim().replace(/\/$/, '');
    if (!base) return 'skipped';
    try {
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
      const response = await fetch(`${base}/auth/v1/health`, {
        headers: key ? { apikey: key } : {},
        signal: AbortSignal.timeout(READINESS_TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return 'ok';
    } catch (error) {
      this.logger.warn(`Readiness: Supabase auth check failed: ${error instanceof Error ? error.message : String(error)}`);
      return 'fail';
    }
  }
}
