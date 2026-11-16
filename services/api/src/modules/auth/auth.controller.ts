import { Body, Controller, Headers, HttpCode, Ip, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { AuthService } from './auth.service';
import { AuthSyncDto } from './dto/auth-sync.dto';
import { JwtAuthGuard } from './jwt-auth.guard';

@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * Onboarding: called by the client after Supabase sign-up / first sign-in.
   * 18+ only (403 `age_restricted`); records terms/privacy(/marketing) consents.
   */
  @Post('sync')
  @HttpCode(200)
  sync(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AuthSyncDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.sync(user, dto, { ip, userAgent });
  }
}
