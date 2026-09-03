import { IsString, Length, Matches } from 'class-validator';

export class VerifyEmailCodeDto {
  /** The 6-digit code from the verification email — see generateVerificationCode. */
  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/, { message: 'Verification code must be 6 digits' })
  code!: string;
}
