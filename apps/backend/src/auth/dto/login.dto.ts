import { IsEmail, IsOptional, IsString, Length } from 'class-validator';
import { NormalizeEmail } from '../../common/decorators/normalize-email.decorator';

export class LoginDto {
  @NormalizeEmail()
  @IsEmail()
  email!: string;

  @IsString()
  password!: string;

  /** Required only when the account has two-factor authentication enabled. */
  @IsOptional()
  @IsString()
  @Length(6, 6)
  code?: string;
}
