import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class AuthSyncDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  locale?: string;

  /** Used only for the age gate; the year itself is never exposed publicly. */
  @IsOptional()
  @IsInt()
  @Min(1900)
  @Max(2100)
  birthYear?: number;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  parentalConsentToken?: string;
}
