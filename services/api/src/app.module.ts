import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppThrottlerGuard } from './common/guards/app-throttler.guard';
import { throttlerOptions } from './common/rate-limits';
import { DatabaseModule } from './database/database.module';
import { buildLoggerParams } from './observability/logging';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { HealthModule } from './modules/health/health.module';
import { PurgeModule } from './modules/purge/purge.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { SearchModule } from './modules/search/search.module';
import { UploadsModule } from './modules/uploads/uploads.module';
import { UsersModule } from './modules/users/users.module';
import { VenuesModule } from './modules/venues/venues.module';
import { WaitlistModule } from './modules/waitlist/waitlist.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env', '.env.local'] }),
    LoggerModule.forRootAsync({ useFactory: () => buildLoggerParams(process.env) }),
    // Factory runs after ConfigModule has loaded .env into process.env.
    ThrottlerModule.forRootAsync({ useFactory: () => throttlerOptions(process.env) }),
    ScheduleModule.forRoot(),
    DatabaseModule,
    HealthModule,
    AuthModule,
    UsersModule,
    VenuesModule,
    ReviewsModule,
    SearchModule,
    UploadsModule,
    WaitlistModule,
    AdminModule,
    PurgeModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: AppThrottlerGuard }],
})
export class AppModule {}
