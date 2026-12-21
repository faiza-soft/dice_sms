import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class SetProviderCostDto {
  @IsString()
  providerAccountId!: string;

  /** Omit to leave it unchanged. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  providerCostCents?: number;

  /** Fixed sell price for this provider's option; null goes back to automatic (cost + margin), omitted leaves it unchanged. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  customPriceCents?: number | null;

  /** See ProviderServiceMap.hiddenFromCustomers' schema comment — omit to leave it unchanged. */
  @IsOptional()
  @IsBoolean()
  hiddenFromCustomers?: boolean;
}
