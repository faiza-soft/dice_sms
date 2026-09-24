import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const POSTGRES_INT_MIN = -2_147_483_647;
const POSTGRES_INT_MAX = 2_147_483_647;

export class UpdateFeatureDto {
  @IsOptional()
  @IsString()
  @MaxLength(50)
  icon?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  body?: string;

  @IsOptional()
  @IsInt()
  @Min(POSTGRES_INT_MIN)
  @Max(POSTGRES_INT_MAX)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
