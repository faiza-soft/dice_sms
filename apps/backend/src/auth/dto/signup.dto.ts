import {
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { NormalizeEmail } from '../../common/decorators/normalize-email.decorator';

export class SignupDto {
  @NormalizeEmail()
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  // Bounds argon2's hashing cost, which scales with input length — an
  // unbounded password field is a cheap CPU-exhaustion amplification vector
  // against /auth/signup's own rate limit.
  @MaxLength(128)
  password!: string;

  /** referral_code of the user who referred this signup, if any (Phase 2). */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  referralCode?: string;
}
