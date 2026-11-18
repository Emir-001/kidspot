import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export const ADMIN_REVIEW_STATUSES = ['pending', 'published', 'rejected'] as const;
export const ADMIN_PHOTO_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const ADMIN_VENUE_STATUSES = ['pending', 'published', 'suspended', 'draft'] as const;
export const ADMIN_REPORT_STATUSES = ['open', 'resolved', 'dismissed'] as const;

export class AdminReviewsQueryDto extends PaginationDto {
  @IsOptional()
  @IsIn(ADMIN_REVIEW_STATUSES)
  status: (typeof ADMIN_REVIEW_STATUSES)[number] = 'pending';
}

export class AdminPhotosQueryDto extends PaginationDto {
  @IsOptional()
  @IsIn(ADMIN_PHOTO_STATUSES)
  status: (typeof ADMIN_PHOTO_STATUSES)[number] = 'pending';
}

export class AdminVenuesQueryDto extends PaginationDto {
  @IsOptional()
  @IsIn(ADMIN_VENUE_STATUSES)
  status: (typeof ADMIN_VENUE_STATUSES)[number] = 'pending';
}

export class AdminReportsQueryDto extends PaginationDto {
  @IsOptional()
  @IsIn(ADMIN_REPORT_STATUSES)
  status: (typeof ADMIN_REPORT_STATUSES)[number] = 'open';
}

export class ReviewDecisionDto {
  @IsIn(['approve', 'reject'])
  decision!: 'approve' | 'reject';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class PhotoDecisionDto {
  @IsIn(['approve', 'reject'])
  decision!: 'approve' | 'reject';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class VenueDecisionDto {
  @IsIn(['publish', 'reject', 'suspend'])
  decision!: 'publish' | 'reject' | 'suspend';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class ResolveReportDto {
  @IsIn(['dismiss', 'remove_content'])
  action!: 'dismiss' | 'remove_content';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class SetRoleDto {
  @IsIn(['parent', 'venue_owner', 'admin'])
  role!: 'parent' | 'venue_owner' | 'admin';
}
