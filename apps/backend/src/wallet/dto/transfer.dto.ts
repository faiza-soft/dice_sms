import { IsEmail, IsInt, Min } from 'class-validator';
import { NormalizeEmail } from '../../common/decorators/normalize-email.decorator';

export class TransferDto {
  @NormalizeEmail()
  @IsEmail()
  toEmail!: string;

  @IsInt()
  @Min(1)
  amountCents!: number;
}
