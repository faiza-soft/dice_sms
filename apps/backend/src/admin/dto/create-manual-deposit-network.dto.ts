import { IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class CreateManualDepositNetworkDto {
  @IsString()
  @MaxLength(20)
  coin!: string;

  @IsString()
  @MaxLength(100)
  network!: string;

  @IsString()
  @MaxLength(200)
  address!: string;

  /** Set via the dedicated upload-image endpoint first, then passed in here — same pattern as the blog cover-image picker. */
  @IsOptional()
  @IsUrl()
  @MaxLength(2000)
  qrImageUrl?: string;
}
