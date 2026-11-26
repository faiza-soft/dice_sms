import {
  IsIn,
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

  /** ProviderBalanceMonitorService auto-disables a provider below this balance — see that class's docstring. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000) // $1,000 — generous ceiling, not a realistic value
  providerLowBalanceThresholdCents?: number;

  /** Durian credits per US dollar — used to turn a Durian credit price into a wholesale cost. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  durianCreditsPerDollar?: number;

  /** Minutes a freshly-rented (non-LTR) number waits for an SMS before auto-expiring — see RentalsService. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  defaultRentMinutes?: number;

  /** "automatic" (Plisio/CoinGate hosted checkout) or "manual" (admin-managed crypto addresses) — see AddFundsModal. */
  @IsOptional()
  @IsIn(['automatic', 'manual'])
  depositMode?: string;
}
