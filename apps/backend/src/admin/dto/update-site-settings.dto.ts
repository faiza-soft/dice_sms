import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateSiteSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  siteName?: string;

  /** Display-only contact address — not validated as a strict email since it may be cleared to "". */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  supportEmail?: string;
}
