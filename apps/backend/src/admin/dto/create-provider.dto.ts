import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateProviderDto {
  /** The primary way an admin identifies this account once several can share the same providerName (e.g. two Tell A Bot accounts) — required, unlike UpdateProviderDto's label which stays optional to edit. */
  @IsString()
  @IsNotEmpty()
  label!: string;

  /** Must match a coded adapter's name (see ProviderRouterService.getKnownProviderNames()) — validated against that list in AdminProvidersService.create(), not here, since the known-name set is owned by the router, not this DTO. */
  @IsString()
  providerName!: string;

  /** Optional — the real, primary secret this provider's adapter needs (SMS-Man's API key, Tell A Bot's api_key). Encrypted before storage; can also be left unset now and configured later via Edit. */
  @IsOptional()
  @IsString()
  apiKey?: string;

  /** Optional — only meaningful for providers needing a second, paired credential value (Tell A Bot's "user"). Ignored by providers that only need apiKey. */
  @IsOptional()
  @IsString()
  apiUsername?: string;
}
