import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { ApiKeyService } from '../api-key.service';

/**
 * Authenticates the legacy sms-activate-compatible surface
 * (LegacyApiController) via `?api_key=` — the same convention DaisySMS and
 * sms-activate use, so existing automation scripts can point at odoSMS by
 * only changing the base URL. Deliberately separate from JwtAuthGuard: the
 * dashboard/app never uses api_key, and this surface never uses JWTs.
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const apiKey = request.query.api_key as string | undefined;
    if (!apiKey) throw new UnauthorizedException('BAD_KEY');

    const user = await this.apiKeyService.findByApiKey(apiKey);
    if (!user) throw new UnauthorizedException('BAD_KEY');
    if (user.isBanned) throw new UnauthorizedException('BANNED');

    (request as Request & { odoUser: typeof user }).odoUser = user;
    return true;
  }
}
