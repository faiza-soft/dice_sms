import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateTestimonialDto {
  @IsString()
  @MaxLength(100)
  name!: string;

  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsString()
  @MaxLength(1000)
  quote!: string;

  @IsOptional()
  @IsInt()
  // Postgres' own Int column ceiling — same reasoning as the money-field
  // bound elsewhere in the codebase.
  @Min(-2_147_483_647)
  @Max(2_147_483_647)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
