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

  it('allows the request through when the route has no @Roles(...) at all', () => {
    const guard = guardRequiring(undefined);
    expect(guard.canActivate(contextWithUser({ role: 'user' }))).toBe(true);
  });

  it('allows the request through when @Roles([]) is empty', () => {
    const guard = guardRequiring([]);
    expect(guard.canActivate(contextWithUser({ role: 'user' }))).toBe(true);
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
});
