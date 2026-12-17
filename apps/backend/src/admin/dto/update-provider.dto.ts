import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

/** Every field an admin can actually change about a provider account after
 * creation — see AdminProvidersService.create() for why providerName/
 * healthStatus/liveBalanceCents aren't here (not real / not identity), and
 * the provider-router docstring for why there's no priority (routing order
 * follows createdAt now, not an admin-set number). apiKey/apiUsername are
 * write-only: omitted or blank leaves the currently-stored credential
 * unchanged (see AdminProvidersService.update()) — they're never read back
 * out to the client, so there's nothing to pre-fill an edit form with. */
export class UpdateProviderDto {
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsString()
  apiKey?: string;

  @IsOptional()
  @IsString()
  apiUsername?: string;

  /** Rename this account's label — blank clears it back to unset (falls back to displaying providerName alone). */
  @IsOptional()
  @IsString()
  label?: string;

  /** Shown next to prices, only to users allowed to see it — blank clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(10)
  shortCode?: string;
}
