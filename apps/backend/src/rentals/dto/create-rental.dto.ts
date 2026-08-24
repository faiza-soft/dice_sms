import { IsInt, IsOptional, IsPositive, IsString } from 'class-validator';

export class CreateRentalDto {
  /** odoSMS's own service code (e.g. "wa" for WhatsApp) — see the services table, not the provider's native code. */
  @IsString()
  serviceCode!: string;

  @IsOptional()
  @IsString()
  areaCode?: string;

  @IsOptional()
  @IsString()
  carrier?: string;

  /** Maximum price the caller accepts, in cents — mirrors DaisySMS's `max_price` API param. */
  @IsOptional()
  @IsInt()
  @IsPositive()
  maxPriceCents?: number;
}
