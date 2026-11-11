import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { RATE_LIMITS } from '../../common/rate-limits';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateReviewDto } from './dto/create-review.dto';
import { ReportDto } from './dto/report.dto';
import { ReviewsService } from './reviews.service';

@Controller('venues/:venueId/reviews')
export class VenueReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get()
  list(
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
    @Query() pagination: PaginationDto,
  ) {
    return this.reviewsService.listForVenue(venueId, pagination.page, pagination.limit);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @Throttle(RATE_LIMITS.reviewWrite)
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('venueId', new ParseUUIDPipe()) venueId: string,
    @Body() dto: CreateReviewDto,
  ) {
    return this.reviewsService.create(user, venueId, dto);
  }
}

@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.reviewsService.remove(user, id);
  }

  @Post(':id/helpful')
  @UseGuards(JwtAuthGuard)
  helpful(@CurrentUser() user: AuthenticatedUser, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.reviewsService.markHelpful(user, id);
  }

  @Post(':id/report')
  @UseGuards(JwtAuthGuard)
  @Throttle(RATE_LIMITS.reviewWrite)
  report(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReportDto,
  ) {
    return this.reviewsService.report(user, id, dto);
  }
}
