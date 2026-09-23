import { IsEmail, IsString, MaxLength } from 'class-validator';
import { NormalizeEmail } from '../../common/decorators/normalize-email.decorator';

export class LoginDto {
  @NormalizeEmail()
  @IsEmail()
  email!: string;

  @IsString()
  // Bounds argon2's hashing cost, which scales with input length — an
  // unbounded password field is a cheap CPU-exhaustion amplification vector
  // against /auth/login's own rate limit.
  @MaxLength(128)
  password!: string;
}
