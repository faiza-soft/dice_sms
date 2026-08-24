import { IsBoolean, IsInt, IsOptional, IsPositive } from 'class-validator';

export class UpdateServiceDto {
  @IsOptional()
  @IsInt()
  @IsPositive()
  basePriceCents?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsBoolean()
  multipleSms?: boolean;
}
