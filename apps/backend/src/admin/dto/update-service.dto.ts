import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsPositive,
  IsString,
  Min,
} from 'class-validator';

export class UpdateServiceDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  code?: string;

  @IsOptional()
  @IsInt()
  @IsPositive()
  basePriceCents?: number;

  /** Daily price for long-term rental — 0 disables LTR for this service. */
  @IsOptional()
  @IsInt()
  @Min(0)
  ltrDailyPriceCents?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  multipleSms?: boolean;
}
