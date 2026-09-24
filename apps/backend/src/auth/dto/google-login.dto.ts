import { IsOptional, IsString, MaxLength } from 'class-validator';

export class GoogleLoginDto {
  @IsString()
  // Real Google ID tokens (JWTs) run to a few KB with all their claims —
  // generous but still bounded against an arbitrarily large payload.
  @MaxLength(4096)
  idToken!: string;

  /**
   * referral_code of the user who referred this signup, if any. Only
   * applied when this call actually creates an account — see
   * SessionService.loginWithGoogle.
   */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  referralCode?: string;
}
