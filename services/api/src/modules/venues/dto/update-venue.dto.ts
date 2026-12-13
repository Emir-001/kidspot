import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsOptionalNonNull, ToNumber } from '../../../common/validation/body-fields';
import { PRICE_RANGES, VENUE_TYPES } from './list-venues.dto';

/**
 * `PATCH /venues/:id` body. Omitted fields keep their value. `null` is only
 * accepted for the nullable columns (description, phone, website), where it
 * clears them; every other field rejects `null` with 400 (NOT NULL columns).
 */
export class UpdateVenueDto {
  /**
   * Optimistic lock: the `version` the editor loaded (GET /venues/:id). A
   * different current version means someone else saved first → 409.
   */
  @ToNumber()
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptionalNonNull()
  @IsString()
  @MinLength(2)
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string | null;

  @IsOptionalNonNull()
  @IsIn(VENUE_TYPES)
  venueType?: (typeof VENUE_TYPES)[number];

  @IsOptionalNonNull()
  @ToNumber()
  @IsInt()
  @Min(0)
  @Max(18)
  ageMin?: number;

  @IsOptionalNonNull()
  @ToNumber()
  @IsInt()
  @Min(0)
  @Max(18)
  ageMax?: number;

  @IsOptionalNonNull()
  @ToNumber()
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @IsOptionalNonNull()
  @ToNumber()
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;

  @IsOptionalNonNull()
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  address?: string;

  @IsOptionalNonNull()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  city?: string;

  @IsOptionalNonNull()
  @Matches(/^[A-Z]{2}$/, { message: 'country must be an ISO 3166-1 alpha-2 code' })
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string | null;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(500)
  website?: string | null;

  @IsOptionalNonNull()
  @IsIn(PRICE_RANGES)
  priceRange?: (typeof PRICE_RANGES)[number];

  @IsOptionalNonNull()
  @IsBoolean()
  hasParking?: boolean;

  @IsOptionalNonNull()
  @IsBoolean()
  hasWc?: boolean;

  @IsOptionalNonNull()
  @IsBoolean()
  hasBabyChanging?: boolean;

  @IsOptionalNonNull()
  @IsBoolean()
  isAccessible?: boolean;

  @IsOptionalNonNull()
  @IsBoolean()
  isIndoor?: boolean;

  @IsOptionalNonNull()
  @IsBoolean()
  isOutdoor?: boolean;
}
