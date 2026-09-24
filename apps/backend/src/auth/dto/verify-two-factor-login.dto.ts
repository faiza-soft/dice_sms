import { IsString, Length, Matches, MaxLength } from 'class-validator';

export class VerifyTwoFactorLoginDto {
  /** From login()'s TWO_FACTOR_REQUIRED response — see TwoFactorService.issuePendingTwoFactorToken. */
  @IsString()
  @MaxLength(4096)
  pendingToken!: string;

  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/, { message: 'Two-factor code must be 6 digits' })
  code!: string;
}
