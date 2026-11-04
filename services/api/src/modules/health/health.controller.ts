import { Controller, Get } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

@Controller('health')
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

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
}
