import { IsString, MaxLength } from 'class-validator';

export class VerifyEmailDto {
  @IsString()
  // Real tokens are randomBytes(32).toString('hex') = 64 chars — generous
  // headroom above that, still bounded.
  @MaxLength(128)
  token!: string;
}
