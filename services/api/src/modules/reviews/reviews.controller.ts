import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { UpdateReviewDto } from './dto/update-review.dto';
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

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @Throttle(RATE_LIMITS.reviewWrite)
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateReviewDto,
  ) {
    return this.reviewsService.update(user, id, dto);
  }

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

@Controller('review-photos')
export class ReviewPhotosController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post(':id/report')
  @UseGuards(JwtAuthGuard)
  @Throttle(RATE_LIMITS.reviewWrite)
  report(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReportDto,
  ) {
    return this.reviewsService.reportPhoto(user, id, dto);
  }
}

/** Lives here (not in UsersController) because UsersModule cannot import ReviewsModule. */
@Controller('users/me/reviews')
@UseGuards(JwtAuthGuard)
export class MyReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  /** The caller's reviews in every status (pending/published/rejected). */
  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() pagination: PaginationDto) {
    return this.reviewsService.listMine(user, pagination.page, pagination.limit);
  }
}
