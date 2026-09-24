import {
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { NormalizeEmail } from '../../common/decorators/normalize-email.decorator';

/** Both optional — send only what's changing. At least one must be present (checked in the service). */
export class UpdateAdminDto {
  @IsOptional()
  @NormalizeEmail()
  @IsEmail()
  email?: string;

  /** Resets the target admin's password directly — no current-password check, since the caller is a different admin exercising admin privilege, not the account owner. Same bounds as SignupDto.password. */
  @IsOptional()
  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  @MaxLength(128)
  password?: string;
}
