import { IsInt, Min } from 'class-validator';

export class CreateDepositDto {
  @IsInt()
  @Min(100) // $1.00 minimum, adjust once real gateway minimums are confirmed
  amountCents!: number;
}
