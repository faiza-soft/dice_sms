import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { JwtPayload, UserRole } from '../auth.service';
import { ROLES_KEY } from '../decorators/roles.decorator';

/**
 * Combine with JwtAuthGuard: `@UseGuards(JwtAuthGuard, RolesGuard)` +
 * `@Roles('admin')`. Mirrors the role check apps/frontend/src/proxy.ts
 * does for page routes — this is the same rule enforced server-side for the
 * API itself, since the frontend guard alone is not a security boundary.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const request = context.switchToHttp().getRequest<{ user?: JwtPayload }>();
    const user = request.user;
    if (!user || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException('Insufficient role for this action');
    }
    return true;
  }
}
