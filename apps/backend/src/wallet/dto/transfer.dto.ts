import { IsEmail, IsInt, Max, Min } from 'class-validator';
import { NormalizeEmail } from '../../common/decorators/normalize-email.decorator';

export class TransferDto {
  @NormalizeEmail()
  @IsEmail()
  toEmail!: string;

  @IsInt()
  @Min(1)
  // Postgres' own Int column ceiling — beyond this, a value that still
  // passes @IsInt() overflows balanceCents at insert time as an unhandled
  // 500 instead of a clean validation error.
  @Max(2_147_483_647)
  amountCents!: number;
}
