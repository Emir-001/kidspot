import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { AuthService } from './auth.service';
import { AuthSyncDto } from './dto/auth-sync.dto';
import { JwtAuthGuard } from './jwt-auth.guard';

@Controller('auth')
@UseGuards(JwtAuthGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /** Called by the client right after Supabase sign-up / first sign-in. */
  @Post('sync')
  sync(@CurrentUser() user: AuthenticatedUser, @Body() dto: AuthSyncDto) {
    return this.authService.sync(user, dto);
  }
}
