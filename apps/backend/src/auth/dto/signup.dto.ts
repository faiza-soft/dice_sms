import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class SignupDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  password!: string;

  /** referral_code of the user who referred this signup, if any (Phase 2). */
  @IsOptional()
  @IsString()
  referralCode?: string;
}
