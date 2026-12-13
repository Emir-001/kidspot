import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsOptionalNonNull, ToNumber } from '../../../common/validation/body-fields';
import { MAX_REVIEW_PHOTOS } from '../../uploads/review-photo-url';

/**
 * `PATCH /reviews/:id` body: every field optional; omitted fields keep their value.
 * overallRating, comment and photos reject `null` (400): overall_rating/photos are
 * NOT NULL, and a null comment would be moderated as "no text" while the stored
 * comment stays (a pending review could be republished). A null category rating or
 * visitDate keeps the stored value, as before.
 */
export class UpdateReviewDto {
  @IsOptionalNonNull()
  @ToNumber()
  @IsInt()
  @Min(1)
  @Max(5)
  overallRating?: number;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(1)
  @Max(5)
  cleanlinessRating?: number;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(1)
  @Max(5)
  funRating?: number;

  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(1)
  @Max(5)
  safetyRating?: number;

  /** Minimum 20 characters, per product spec. */
  @IsOptionalNonNull()
  @IsString()
  @MinLength(20)
  @MaxLength(4000)
  comment?: string;

  /**
   * Public URLs returned by POST /uploads/review-photo (max 4). The service
   * rejects anything outside this user's folder of the review-photos bucket.
   */
  @IsOptionalNonNull()
  @IsArray()
  @ArrayMaxSize(MAX_REVIEW_PHOTOS)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  photos?: string[];

  @IsOptional()
  @IsDateString()
  visitDate?: string;
}
