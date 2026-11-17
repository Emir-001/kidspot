import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { OptionalJwtAuthGuard } from './optional-jwt-auth.guard';
import { SupabaseAdminService } from './supabase-admin.service';
import { SupabaseJwtService } from './supabase-jwt.service';

/** Global so every feature module can `@UseGuards(JwtAuthGuard)` without re-importing. */
@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthService, SupabaseJwtService, SupabaseAdminService, JwtAuthGuard, OptionalJwtAuthGuard],
  exports: [
    AuthService,
    SupabaseJwtService,
    SupabaseAdminService,
    JwtAuthGuard,
    OptionalJwtAuthGuard,
  ],
})
export class AuthModule {}
