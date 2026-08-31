import { IsBoolean } from 'class-validator';

export class SetAutoRenewDto {
  @IsBoolean()
  enabled!: boolean;
}
