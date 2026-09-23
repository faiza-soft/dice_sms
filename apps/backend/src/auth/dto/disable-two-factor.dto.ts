import { IsString, MaxLength } from 'class-validator';

export class DisableTwoFactorDto {
  @IsString()
  // Bounds argon2's hashing cost — see signup.dto.ts's password field.
  @MaxLength(128)
  password!: string;
}
