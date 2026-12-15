import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, Length } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateCryptomusConfigDto {
  @IsOptional()
  @Transform(trim)
  @IsUUID('all', {
    message: 'Merchant ID must be the UUID shown in your Cryptomus settings',
  })
  merchantId?: string;

  /** Write-only — omitted means "keep the saved one". */
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(10, 500)
  apiKey?: string;
}
