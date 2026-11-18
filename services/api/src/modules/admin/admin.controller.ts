import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import {
  AdminPhotosQueryDto,
  AdminReportsQueryDto,
  AdminReviewsQueryDto,
  AdminVenuesQueryDto,
  PhotoDecisionDto,
  ResolveReportDto,
  ReviewDecisionDto,
  SetRoleDto,
  VenueDecisionDto,
} from './dto/admin.dto';

/** Everything under /admin needs a bearer token of an onboarded user whose role is `admin`. */
@Controller('admin')
@UseGuards(JwtAuthGuard, AdminGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('moderation/summary')
  summary() {
    return this.adminService.summary();
  }

  @Get('reviews')
  reviews(@Query() query: AdminReviewsQueryDto) {
    return this.adminService.listReviews(query.status, query.page, query.limit);
  }

  @Post('reviews/:id/decision')
  @HttpCode(200)
  decideReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ReviewDecisionDto,
  ) {
    return this.adminService.decideReview(user, id, dto.decision, dto.note);
  }

  @Get('photos')
  photos(@Query() query: AdminPhotosQueryDto) {
    return this.adminService.listPhotos(query.status, query.page, query.limit);
  }

  @Post('photos/:id/decision')
  @HttpCode(200)
  decidePhoto(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: PhotoDecisionDto,
  ) {
    return this.adminService.decidePhoto(user, id, dto.decision, dto.note);
  }

  @Get('venues')
  venues(@Query() query: AdminVenuesQueryDto) {
    return this.adminService.listVenues(query.status, query.page, query.limit);
  }

  @Post('venues/:id/decision')
  @HttpCode(200)
  decideVenue(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: VenueDecisionDto,
  ) {
    return this.adminService.decideVenue(user, id, dto.decision, dto.note);
  }

  @Get('reports')
  reports(@Query() query: AdminReportsQueryDto) {
    return this.adminService.listReports(query.status, query.page, query.limit);
  }

  @Post('reports/:id/resolve')
  @HttpCode(200)
  resolveReport(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ResolveReportDto,
  ) {
    return this.adminService.resolveReport(user, id, dto.action, dto.note);
  }

  @Post('users/:id/role')
  @HttpCode(200)
  setRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: SetRoleDto,
  ) {
    return this.adminService.setRole(user, id, dto.role);
  }
}
