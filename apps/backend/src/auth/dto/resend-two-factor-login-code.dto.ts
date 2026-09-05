import { IsString } from 'class-validator';

export class ResendTwoFactorLoginCodeDto {
  @IsString()
  pendingToken!: string;
}
