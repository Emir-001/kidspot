import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class ReportDto {
  @IsIn(['spam', 'offensive', 'child_safety', 'inaccurate', 'other'])
  reason!: 'spam' | 'offensive' | 'child_safety' | 'inaccurate' | 'other';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  details?: string;
}
