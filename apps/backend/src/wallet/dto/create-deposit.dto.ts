import { IsInt, Max, Min } from 'class-validator';

export class CreateDepositDto {
  @IsInt()
  @Min(500) // $5.00 minimum — matches the Add Funds modal's stated minimum
  // Postgres' own Int column ceiling — beyond this, a value that still
  // passes @IsInt() overflows balanceCents at insert time as an unhandled
  // 500 instead of a clean validation error.
  @Max(2_147_483_647)
  amountCents!: number;
}
