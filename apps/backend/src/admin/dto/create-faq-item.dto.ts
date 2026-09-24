import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// Postgres' own Int column ceiling — same reasoning as the money-field
// bound elsewhere: beyond this, a value that still passes @IsInt() (JS
// represents it exactly) overflows the column at insert time as an
// unhandled 500 instead of a clean validation error.
const POSTGRES_INT_MIN = -2_147_483_647;
const POSTGRES_INT_MAX = 2_147_483_647;

export class CreateFaqItemDto {
  @IsString()
  @MaxLength(100)
  category!: string;

  @IsString()
  @MaxLength(300)
  question!: string;

  @IsString()
  @MaxLength(2000)
  answer!: string;

  @IsOptional()
  @IsInt()
  @Min(POSTGRES_INT_MIN)
  @Max(POSTGRES_INT_MAX)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
