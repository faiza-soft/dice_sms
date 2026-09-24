import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateRentalDto {
  /** odoSMS's own service code (e.g. "wa" for WhatsApp) — see the services table, not the provider's native code. */
  @IsString()
  @MaxLength(64)
  serviceCode!: string;

  @IsOptional()
  @IsString()
  areaCode?: string;

  @IsOptional()
  @IsString()
  carrier?: string;

  /** Provider-native country code from GET /services/:code/countries — only honored by adapters that support it (see ProviderAdapter.getCountryList). */
  @IsOptional()
  @IsString()
  countryCode?: string;

  /** Maximum price the caller accepts, in cents — mirrors DaisySMS's `max_price` API param. */
  @IsOptional()
  @IsInt()
  @IsPositive()
  maxPriceCents?: number;

  /**
   * Long-term rental — charged Service.ltrDailyPriceCents upfront for the
   * first day instead of Service.basePriceCents on code receipt, kept alive
   * for repeat use, and (if autoRenew stays on) billed again every 24h by
   * LtrBillingCron rather than expiring after Service.rentMinutes.
   */
  @IsOptional()
  @IsBoolean()
  isLtr?: boolean;
}
