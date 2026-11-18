import {
  IsUrl,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// Postgres' own Int column ceiling — same as create-service.dto.ts.
const POSTGRES_INT_MAX = 2_147_483_647;

export class UpdateServiceDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  code?: string;

  // basePriceCents is intentionally NOT editable here — it's a derived
  // figure (cheapest active provider's cost + margin), kept in sync by
  // ServicePricingService.syncSellPrice/resyncAllPrices whenever a
  // provider's cost changes. A manual override here would silently get
  // reverted by the next sync and never actually affects what a pinned-
  // provider rental bills (see rentals.service.ts's resolvePinnedUnitCostCents)
  // — see the "admin price edit has no effect on billing" audit finding.
  // To change what customers pay for a service, edit the provider's own
  // cost via PATCH :id/provider-cost instead.

  /** Daily price for long-term rental — 0 disables LTR for this service. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(POSTGRES_INT_MAX)
  ltrDailyPriceCents?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  multipleSms?: boolean;

  /** https URL of the brand icon, or null to clear it and use the built-in fallback. */
  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  iconUrl?: string | null;

  /** Position on the public catalog (lower first); null clears it so the service sorts by name. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(POSTGRES_INT_MAX)
  displayOrder?: number | null;

  /**
   * Admin-curated display grouping — see Service.familyKey's own schema
   * comment for the full contract (value = the primary member's own code;
   * every sibling just needs to match it). Null clears the grouping,
   * standing this service alone again.
   */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  familyKey?: string | null;
}
