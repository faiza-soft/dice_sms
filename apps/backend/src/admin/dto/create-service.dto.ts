import { IsBoolean, IsInt, IsOptional, IsPositive, IsString } from 'class-validator';

export class CreateServiceDto {
  @IsString()
  name!: string;

  @IsString()
  code!: string;

  @IsInt()
  @IsPositive()
  basePriceCents!: number;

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
}
