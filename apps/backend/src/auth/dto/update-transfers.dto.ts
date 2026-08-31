import { IsBoolean } from 'class-validator';

export class UpdateTransfersDto {
  @IsBoolean()
  enabled!: boolean;
}
