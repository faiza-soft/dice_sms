import { IsInt, IsString, Max, Min } from 'class-validator';

export class SetProviderCostDto {
  @IsString()
  providerAccountId!: string;

  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  providerCostCents!: number;
}
