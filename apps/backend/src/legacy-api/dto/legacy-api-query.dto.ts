import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Query shape for the sms-activate-compatible surface (LegacyApiController).
 * Every field is optional and loosely typed on purpose — which ones matter
 * depends on `action` (a discriminated switch, not a fixed shape), matching
 * the real sms-activate contract this mirrors. This DTO exists to give the
 * global ValidationPipe something to bind to (bounding type/length on an
 * authenticated, money-spending surface) without changing the endpoint's
 * existing behavior for any currently-valid request — an unrecognized
 * `action` value still reaches the controller's own 'BAD_ACTION' handling
 * rather than being rejected here.
 */
export class LegacyApiQueryDto {
  /** Read directly off the raw request by ApiKeyGuard before this DTO binds — listed here only so `forbidNonWhitelisted` doesn't reject it. */
  @IsOptional()
  @IsString()
  @MaxLength(128)
  api_key?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  action?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  service?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  areas?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  carriers?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  max_price?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  id?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4)
  status?: string;
}
