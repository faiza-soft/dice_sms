import { IsInt, Min } from 'class-validator';

export class CreateDepositDto {
  @IsInt()
  @Min(500) // $5.00 minimum — matches the Add Funds modal's stated minimum
  amountCents!: number;
}
