import { IsOptional, IsString } from 'class-validator';

export class GoogleLoginDto {
  @IsString()
  idToken!: string;

  /**
   * referral_code of the user who referred this signup, if any. Only
   * applied when this call actually creates an account — see
   * SessionService.loginWithGoogle.
   */
  @IsOptional()
  @IsString()
  referralCode?: string;
}
