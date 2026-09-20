import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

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

  /** e.g. 60 means "get another code" charges 160% of the rental's original price — see RentalsService.resend. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(500)
  shortTermResendSurchargePercent?: number;
}
