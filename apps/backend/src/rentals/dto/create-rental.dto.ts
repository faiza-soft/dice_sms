import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class CreateRentalDto {
  /** odoSMS's own service code (e.g. "wa" for WhatsApp) — see the services table, not the provider's native code. */
  @IsString()
  @MaxLength(64)
  serviceCode!: string;

  // Forwarded verbatim into live provider API calls (sms-man's country_id,
  // durianrcs's cuy, getatext's area_codes/carrier, tellabot's areacode) —
  // no allowlist here (that would need per-provider knowledge this DTO
  // doesn't have), but a generous length cap stops an arbitrary/oversized
  // string from reaching the upstream wholesale provider unvalidated,
  // matching LegacyApiQueryDto's own convention for caller-supplied values.
  @IsOptional()
  @IsString()
  @MaxLength(32)
  areaCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  carrier?: string;

  /** Provider-native country code from GET /services/:code/countries — only honored by adapters that support it (see ProviderAdapter.getCountryList). */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  countryCode?: string;

  /**
   * One specific ProviderAccount.id, from GET /services/:code/price-options'
   * "no state selected" flat price list — the customer picked this exact
   * (service, provider) price, so RentalsService.reserveNumber() must try
   * only this one and fail outright rather than silently substituting a
   * different provider's price. Mutually exclusive with areaCode in
   * practice (the RentNumberModal only ever sends one or the other), but
   * both are accepted independently here; reserveNumber() decides
   * precedence.
   */
  @IsOptional()
  @IsUUID()
  providerAccountId?: string;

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
