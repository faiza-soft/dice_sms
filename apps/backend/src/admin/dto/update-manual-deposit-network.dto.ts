import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
} from 'class-validator';

export class UpdateManualDepositNetworkDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  coin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  network?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;

  @IsOptional()
  @IsUrl()
  @MaxLength(2000)
  qrImageUrl?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  displayOrder?: number;
}
