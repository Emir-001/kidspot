import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { buildDataSourceOptions } from './data-source';
import { DatabaseService } from './database.service';
import { ENTITIES } from './entities';

/**
 * Global: the TypeORM DataSource and a Repository for every entity
 * (`@InjectRepository(Entity)`) are available to all modules.
 */
@Global()
@Module({
  imports: [
    // Factory runs after ConfigModule has loaded .env into process.env.
    // retryAttempts 0: fail fast on a bad DATABASE_URL, as the pg pool did.
    TypeOrmModule.forRootAsync({
      useFactory: () => ({ ...buildDataSourceOptions(process.env), retryAttempts: 0 }),
    }),
    TypeOrmModule.forFeature(ENTITIES),
  ],
  providers: [DatabaseService],
  exports: [DatabaseService, TypeOrmModule],
})
export class DatabaseModule {}
