import { Type } from 'class-transformer';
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
import { MAX_REVIEW_PHOTOS } from '../../uploads/review-photo-url';

/** `PATCH /reviews/:id` body: every field optional; omitted fields keep their value. */
export class UpdateReviewDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  overallRating?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  cleanlinessRating?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  funRating?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  safetyRating?: number;

  /** Minimum 20 characters, per product spec. */
  @IsOptional()
  @IsString()
  @MinLength(20)
  @MaxLength(4000)
  comment?: string;

  /**
   * Public URLs returned by POST /uploads/review-photo (max 4). The service
   * rejects anything outside this user's folder of the review-photos bucket.
   */
  @IsOptional()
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
