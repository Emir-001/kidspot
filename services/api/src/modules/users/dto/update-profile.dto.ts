import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { IsOptionalNonNull } from '../../../common/validation/body-fields';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  displayName?: string;

  /** users.locale is NOT NULL: omit it to keep the stored value, `null` → 400. */
  @IsOptionalNonNull()
  @IsString()
  @MaxLength(10)
  locale?: string;
}
