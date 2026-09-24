import { IsString, MaxLength } from 'class-validator';

export class ResendTwoFactorLoginCodeDto {
  @IsString()
  @MaxLength(4096)
  pendingToken!: string;
}
