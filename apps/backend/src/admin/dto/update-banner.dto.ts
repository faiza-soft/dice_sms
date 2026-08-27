import { IsBoolean, IsString, MaxLength } from 'class-validator';

export class UpdateBannerDto {
  @IsString()
  @MaxLength(500)
  message!: string;

  @IsBoolean()
  isEnabled!: boolean;
}
