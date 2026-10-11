import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

/**
 * Covers TESTING_STRATEGY.md §3 priority #5's JwtAuthGuard slot —
 * JwtAuthGuard itself (`export class JwtAuthGuard extends AuthGuard('jwt')
 * {}`) is a one-line Passport wrapper with no logic of its own to test; the
 * actual auth-bug risk that priority is about (locked-out legitimate
 * users, or worse, unauthorized access) lives entirely in this strategy's
 * validate() — the session-revocation check (tokenVersion) and the
 * ban/delete re-check against the *current* database state, not just
 * whatever the token happened to claim when it was issued.
 */
describe('JwtStrategy', () => {
  let prisma: any;
  let config: any;
  let strategy: JwtStrategy;

  const payload = {
    sub: 'user-1',
    email: 'a@example.com',
    role: 'user' as const,
    tokenVersion: 3,
  };

  beforeEach(() => {
    prisma = { user: { findUnique: jest.fn() } };
    config = {
      get: jest.fn().mockReturnValue('test-jwt-secret-at-least-32-chars-long'),
    };
    strategy = new JwtStrategy(config, prisma);
  });

  it('rejects when no user with that id exists (e.g. a deleted-then-recreated id, or a forged sub)', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(strategy.validate(payload)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('rejects a banned account even with a currently-matching tokenVersion', async () => {
    prisma.user.findUnique.mockResolvedValue({
      email: 'a@example.com',
      role: 'user',
      tokenVersion: 3,
      isBanned: true,
      deletedAt: null,
    });
    await expect(strategy.validate(payload)).rejects.toThrow(
      'Session is no longer valid',
    );
  });

  it('rejects a soft-deleted account', async () => {
    prisma.user.findUnique.mockResolvedValue({
      email: 'a@example.com',
      role: 'user',
      tokenVersion: 3,
      isBanned: false,
      deletedAt: new Date(),
    });
    await expect(strategy.validate(payload)).rejects.toThrow(
      'Session is no longer valid',
    );
  });

  it('rejects a stale token whose tokenVersion no longer matches the account (revoked by logout/reset)', async () => {
    prisma.user.findUnique.mockResolvedValue({
      email: 'a@example.com',
      role: 'user',
      tokenVersion: 4,
      isBanned: false,
      deletedAt: null,
    });
    await expect(strategy.validate(payload)).rejects.toThrow(
      'Session is no longer valid',
    );
  });

  it('accepts a valid, unrevoked, unbanned, non-deleted session and returns the payload (with a freshly-derived role) as request.user', async () => {
    prisma.user.findUnique.mockResolvedValue({
      email: 'a@example.com',
      role: 'user',
      tokenVersion: 3,
      isBanned: false,
      deletedAt: null,
    });
    await expect(strategy.validate(payload)).resolves.toEqual({
      ...payload,
      email: 'a@example.com',
      role: 'user',
    });
  });

  /**
   * The actual bug: role used to ride forward unchanged from `payload.role`
   * as issued at login, so an admin grant pulled via ADMIN_EMAILS kept
   * working off the token's stale claim for up to its full 7-day lifetime —
   * unlike isBanned/tokenVersion, which this method already re-checks
   * against the DB on every request.
   */
  it('revokes a stale ADMIN_EMAILS-granted admin role the moment the DB no longer backs it, even mid-token', async () => {
    const stalePayload = { ...payload, role: 'admin' as const };
    prisma.user.findUnique.mockResolvedValue({
      email: 'a@example.com', // no longer in ADMIN_EMAILS (unset below), and User.role is plain 'user'
      role: 'user',
      tokenVersion: 3,
      isBanned: false,
      deletedAt: null,
    });
    const originalAdminEmails = process.env.ADMIN_EMAILS;
    process.env.ADMIN_EMAILS = '';
    try {
      const result = await strategy.validate(stalePayload);
      expect(result.role).toBe('user');
    } finally {
      process.env.ADMIN_EMAILS = originalAdminEmails;
    }
  });
});
