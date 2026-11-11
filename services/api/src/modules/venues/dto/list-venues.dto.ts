import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationDto } from '../../../common/dto/pagination.dto';

export const VENUE_TYPES = [
  'restaurant',
  'cafe',
  'park',
  'playground',
  'museum',
  'aquapark',
  'indoor_play',
  'zoo',
  'library',
  'other',
] as const;

export const PRICE_RANGES = ['free', 'low', 'medium', 'high'] as const;

export const VENUE_SORTS = ['distance', 'rating'] as const;

export class ListVenuesDto extends PaginationDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  lat?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  lng?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(100_000)
  radiusMeters?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(18)
  age?: number;

  /** Age range filter: matches venues whose [ageMin, ageMax] overlaps [ageFrom, ageTo]. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(18)
  ageFrom?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(18)
  ageTo?: number;

  /** `distance` requires lat/lng. Default: distance when lat/lng are given, then rating. */
  @IsOptional()
  @IsIn(VENUE_SORTS)
  sort?: (typeof VENUE_SORTS)[number];

  @IsOptional()
  @IsIn(VENUE_TYPES)
  venueType?: (typeof VENUE_TYPES)[number];

  /** City slug (see `GET /cities`); plain city names are accepted too. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsIn(PRICE_RANGES)
  priceRange?: (typeof PRICE_RANGES)[number];

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  openNow?: boolean;
}
