import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class SetProviderCostDto {
  @IsString()
  providerAccountId!: string;

  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  providerCostCents!: number;

  /** See ProviderServiceMap.hiddenFromCustomers' schema comment — omit to leave it unchanged. */
  @IsOptional()
  @IsBoolean()
  hiddenFromCustomers?: boolean;
}
