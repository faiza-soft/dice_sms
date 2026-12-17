import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';

// Postgres' own Int column ceiling (balanceCents is a 4-byte int) — beyond
// this, a value that still passes @IsInt() (JS represents it exactly)
// overflows the column at insert time as an unhandled 500 instead of a
// clean validation error.
const POSTGRES_INT_MAX = 2_147_483_647;

export class AdjustUserDto {
  /** Positive to credit, negative to debit — always logged as an admin-adjustment Transaction. */
  @IsOptional()
  @IsInt()
  @Min(-POSTGRES_INT_MAX)
  @Max(POSTGRES_INT_MAX)
  balanceAdjustmentCents?: number;

  @IsOptional()
  @IsBoolean()
  isBanned?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(POSTGRES_INT_MAX)
  rentalLimit?: number;

  @IsOptional()
  @IsBoolean()
  transfersEnabled?: boolean;

  /** Lets this user see which provider is behind each price — see visibleProviderCodes. */
  @IsOptional()
  @IsBoolean()
  showProviderCode?: boolean;
}
