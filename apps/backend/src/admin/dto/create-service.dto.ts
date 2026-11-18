import {
  IsUrl,
  IsBoolean,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// Postgres' own Int column ceiling — beyond this, a value that still passes
// @IsInt() (JS represents it exactly) overflows the *Cents column at insert
// time as an unhandled 500 instead of a clean validation error.
const POSTGRES_INT_MAX = 2_147_483_647;

export class CreateServiceDto {
  @IsString()
  @MaxLength(200)
  name!: string;

  @IsString()
  @MaxLength(200)
  code!: string;

  @IsInt()
  @IsPositive()
  @Max(POSTGRES_INT_MAX)
  basePriceCents!: number;

  /** Daily price for long-term rental — unset (or 0) means this service doesn't offer LTR. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(POSTGRES_INT_MAX)
  ltrDailyPriceCents?: number;

  @IsOptional()
  @IsInt()
  rentMinutes?: number;

  @IsOptional()
  @IsBoolean()
  multipleSms?: boolean;

  /** Provider's native code for this service — required to map to a working ProviderServiceMap row. */
  @IsString()
  @MaxLength(200)
  providerServiceCode!: string;

  @IsInt()
  @IsPositive()
  @Max(POSTGRES_INT_MAX)
  providerCostCents!: number;

  /** Which ProviderAccount to map this service to — the one the admin actually browsed/picked in the catalog picker. Falls back to the current highest-priority active provider when omitted (e.g. the manual-entry path, which never browsed a specific provider's catalog). */
  @IsOptional()
  @IsString()
  providerAccountId?: string;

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
   * Set true only after the admin has seen and dismissed the
   * same-name-already-exists warning (see AdminServicesService.create) — lets
   * a genuinely distinct product that happens to share a display name with
   * an existing active service (e.g. a provider's catalog listing two
   * different real SKUs both called the same brand name) still be added,
   * instead of permanently blocking it. Never set by the "Add Service" form
   * on its first submit.
   */
  @IsOptional()
  @IsBoolean()
  confirmDuplicateName?: boolean;
}
