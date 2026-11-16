import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RATE_LIMITS } from '../../common/rate-limits';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ReviewPhotoUploadDto } from './dto/review-photo-upload.dto';
import { UploadsService } from './uploads.service';

@Controller('uploads')
@UseGuards(JwtAuthGuard)
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post('review-photo')
  @Throttle(RATE_LIMITS.reviewWrite)
  reviewPhoto(@CurrentUser() user: AuthenticatedUser, @Body() dto: ReviewPhotoUploadDto) {
    return this.uploadsService.createReviewPhotoTicket(user, dto);
  }
}
