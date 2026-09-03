import { IsString, Length } from 'class-validator';

export class ValidateReferralCodeDto {
  /** 8 uppercase hex characters — see generateReferralCode in auth.service.ts. */
  @IsString()
  @Length(1, 64)
  code!: string;
}
