import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';

export class CreateServiceDto {
  @IsString()
  name!: string;

  @IsString()
  code!: string;

  @IsInt()
  @IsPositive()
  basePriceCents!: number;

  /** Daily price for long-term rental — unset (or 0) means this service doesn't offer LTR. */
  @IsOptional()
  @IsInt()
  @Min(0)
  ltrDailyPriceCents?: number;

  @IsOptional()
  @IsInt()
  rentMinutes?: number;

  @IsOptional()
  @IsBoolean()
  multipleSms?: boolean;

  /** Provider's native code for this service — required to map to a working ProviderServiceMap row. */
  @IsString()
  providerServiceCode!: string;

  @IsInt()
  @IsPositive()
  providerCostCents!: number;

  /** Which ProviderAccount to map this service to — the one the admin actually browsed/picked in the catalog picker. Falls back to the current highest-priority active provider when omitted (e.g. the manual-entry path, which never browsed a specific provider's catalog). */
  @IsOptional()
  @IsString()
  providerAccountId?: string;
}
