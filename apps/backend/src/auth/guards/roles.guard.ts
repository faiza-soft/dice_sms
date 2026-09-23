import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { JwtPayload, UserRole } from '../jwt-payload';
import { ROLES_KEY } from '../decorators/roles.decorator';

/**
 * Combine with JwtAuthGuard: `@UseGuards(JwtAuthGuard, RolesGuard)` +
 * `@Roles('admin')`. Mirrors the role check apps/frontend/src/proxy.ts
 * does for page routes — this is the same rule enforced server-side for the
 * API itself, since the frontend guard alone is not a security boundary.
 *
 * Deny-by-default when no `@Roles(...)` is present (ADR-006): every real
 * route in this codebase reaches RolesGuard exclusively via the composed
 * `AdminOnly()`/`StaffOrAdmin()` decorators, which always attach a
 * non-empty `@Roles(...)` alongside the guard — so this guard's presence
 * in `@UseGuards(...)` always means role-restriction was intended. A route
 * that only needs "logged in, no role restriction" uses `JwtAuthGuard`
 * alone and never references RolesGuard at all. Missing/empty role
 * metadata on a RolesGuard-protected route is therefore unambiguously a
 * misconfiguration (e.g. a future `@UseGuards(JwtAuthGuard, RolesGuard)`
 * added without the matching `@Roles(...)`), not a valid "any authenticated
 * user" signal — silently allowing it through would accidentally grant
 * elevated access. Audited every current usage before this change: no
 * existing route relied on the old fail-open behavior.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles || requiredRoles.length === 0) {
      throw new ForbiddenException(
        'This route is protected by RolesGuard but declares no allowed roles — denying by default rather than granting unrestricted access.',
      );
    }

    const request = context.switchToHttp().getRequest<{ user?: JwtPayload }>();
    const user = request.user;
    if (!user || !requiredRoles.includes(user.role)) {
      throw new ForbiddenException('Insufficient role for this action');
    }
    return true;
  }
}
