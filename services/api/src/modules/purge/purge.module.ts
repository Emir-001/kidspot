import { Module } from '@nestjs/common';
import { PurgeJob } from './purge.job';
import { PurgeService } from './purge.service';

/** DatabaseService (advisory lock), the TypeORM DataSource and SupabaseAdminService come from the global Database/Auth modules. */
@Module({
  providers: [PurgeService, PurgeJob],
  exports: [PurgeService],
})
export class PurgeModule {}
