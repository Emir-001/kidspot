import { Transform } from 'class-transformer';
import { Equals, IsBoolean, IsEmail, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class JoinWaitlistDto {
  @Transform(trim)
  @IsEmail({}, { message: 'email must be a valid email address' })
  @MaxLength(254)
  email!: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @Matches(/^[a-z]{2}(-[A-Z]{2})?$/, { message: 'locale must look like "tr" or "en-GB"' })
  locale?: string;

  /** Explicit KVKK/GDPR consent. Anything but `true` is rejected. */
  @IsBoolean()
  @Equals(true, { message: 'consent must be true to join the waitlist' })
  consent!: boolean;
}
