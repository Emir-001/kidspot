import {
  Equals,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

/** `POST /auth/sync` body (shared-types `SyncProfileInput`). */
export class AuthSyncDto {
  /** Used only for the 18+ age gate; no full birth date is ever stored. */
  @IsInt()
  @Min(1900)
  @Max(2100)
  birthYear!: number;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  locale?: string;

  @IsBoolean()
  @Equals(true, { message: 'acceptTerms must be true' })
  acceptTerms!: true;

  @IsBoolean()
  @Equals(true, { message: 'acceptPrivacy must be true' })
  acceptPrivacy!: true;

  @IsOptional()
  @IsBoolean()
  marketingOptIn?: boolean;

  /** Version of the terms/privacy texts the user accepted, e.g. "2026-11-01". */
  @IsString()
  @MaxLength(20)
  @Matches(/^[A-Za-z0-9._-]+$/, { message: 'policyVersion may contain letters, digits, ".", "_" and "-"' })
  policyVersion!: string;
}
