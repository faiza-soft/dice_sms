import { IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  // Bounds argon2's hashing cost — see signup.dto.ts's password field.
  @MaxLength(128)
  currentPassword!: string;

  @IsString()
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  @MaxLength(128)
  newPassword!: string;
}
