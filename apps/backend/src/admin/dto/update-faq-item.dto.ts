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

export class UpdateFaqItemDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  question?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  answer?: string;

  @IsOptional()
  @IsInt()
  @Min(POSTGRES_INT_MIN)
  @Max(POSTGRES_INT_MAX)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
