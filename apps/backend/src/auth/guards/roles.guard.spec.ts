import { ForbiddenException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { RolesGuard } from './roles.guard';

/**
 * Covers TESTING_STRATEGY.md §3 priority #5 — RolesGuard is the server-side
 * enforcement of the role matrix (docs/02-business/permissions.md); the
 * frontend's own role check is not a security boundary on its own.
 */
describe('RolesGuard', () => {
  function contextWithUser(
    user: { role: string } | undefined,
  ): ExecutionContext {
    const request = { user };
    return {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => undefined,
      getClass: () => undefined,
    } as unknown as ExecutionContext;
  }

  function guardRequiring(roles: string[] | undefined): RolesGuard {
    const reflector: any = {
      getAllAndOverride: jest.fn().mockReturnValue(roles),
    };
    return new RolesGuard(reflector);
  }

  /**
   * ADR-006 regression coverage — the actual bug: this guard used to
   * `return true` when a route had RolesGuard applied but no (or empty)
   * @Roles(...) metadata, meaning any authenticated user (or, combined
   * with a missing auth check elsewhere, potentially anyone) could reach
   * it. Deny-by-default now — missing role metadata on a RolesGuard route
   * is treated as a misconfiguration, not "no restriction intended".
   */
  it('denies (does not accidentally grant elevated access) when the route has no @Roles(...) at all', () => {
    const guard = guardRequiring(undefined);
    expect(() => guard.canActivate(contextWithUser({ role: 'user' }))).toThrow(
      ForbiddenException,
    );
  });

  it('denies when @Roles([]) is empty', () => {
    const guard = guardRequiring([]);
    expect(() => guard.canActivate(contextWithUser({ role: 'user' }))).toThrow(
      ForbiddenException,
    );
  });

  it('denies even when no user is on the request at all and no roles are declared — never falls through to "allowed"', () => {
    const guard = guardRequiring(undefined);
    expect(() => guard.canActivate(contextWithUser(undefined))).toThrow(
      ForbiddenException,
    );
  });

  it('allows a matching role through', () => {
    const guard = guardRequiring(['admin', 'staff']);
    expect(guard.canActivate(contextWithUser({ role: 'staff' }))).toBe(true);
  });

  it('forbids a role not in the required list', () => {
    const guard = guardRequiring(['admin']);
    expect(() => guard.canActivate(contextWithUser({ role: 'user' }))).toThrow(
      ForbiddenException,
    );
  });

  it('forbids when there is no authenticated user on the request at all', () => {
    const guard = guardRequiring(['admin']);
    expect(() => guard.canActivate(contextWithUser(undefined))).toThrow(
      ForbiddenException,
    );
  });

  // Explicit role-matrix coverage per route-required-roles, matching the
  // real AdminOnly()/StaffOrAdmin() shapes used throughout the codebase.
  describe('role matrix', () => {
    it('admin → allowed on an admin-only route', () => {
      const guard = guardRequiring(['admin']);
      expect(guard.canActivate(contextWithUser({ role: 'admin' }))).toBe(true);
    });

    it('staff → denied on an admin-only route', () => {
      const guard = guardRequiring(['admin']);
      expect(() =>
        guard.canActivate(contextWithUser({ role: 'staff' })),
      ).toThrow(ForbiddenException);
    });

    it('staff → allowed on a staff-or-admin route', () => {
      const guard = guardRequiring(['staff', 'admin']);
      expect(guard.canActivate(contextWithUser({ role: 'staff' }))).toBe(true);
    });

    it('client (plain user) → denied on a staff-or-admin route', () => {
      const guard = guardRequiring(['staff', 'admin']);
      expect(() =>
        guard.canActivate(contextWithUser({ role: 'user' })),
      ).toThrow(ForbiddenException);
    });

    it('client (plain user) → denied on an admin-only route', () => {
      const guard = guardRequiring(['admin']);
      expect(() =>
        guard.canActivate(contextWithUser({ role: 'user' })),
      ).toThrow(ForbiddenException);
    });
  });
});
