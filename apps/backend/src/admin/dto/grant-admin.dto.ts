import {
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { NormalizeEmail } from '../../common/decorators/normalize-email.decorator';

export class GrantAdminDto {
  @NormalizeEmail()
  @IsEmail()
  email!: string;

  /**
   * Omit to grant admin to an existing account (the original behavior —
   * 404s if no account exists yet). Provide it to create a brand-new admin
   * account directly, skipping signup — same bounds as SignupDto.password.
   */
  @IsOptional()
  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  @MaxLength(128)
  password?: string;
}
