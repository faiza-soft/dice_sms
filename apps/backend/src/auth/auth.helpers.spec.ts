import { roleOf } from './auth.helpers';

/**
 * Previously exercised indirectly through AuthService.login() (see git
 * history) — tested directly against the pure function now that it lives
 * outside any one service, since every service that issues a session needs
 * the exact same role-resolution rule.
 */
describe('roleOf (ADMIN_EMAILS break-glass bootstrap)', () => {
  const ORIGINAL_ENV = process.env;

  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it('grants admin via ADMIN_EMAILS even when User.role is "user" (case-insensitive)', () => {
    process.env = {
      ...ORIGINAL_ENV,
      ADMIN_EMAILS: 'Boss@Example.com, other@example.com',
    };
    expect(roleOf({ email: 'boss@example.com', role: 'user' })).toBe('admin');
  });

  it('does not grant admin to an email not listed in ADMIN_EMAILS', () => {
    process.env = { ...ORIGINAL_ENV, ADMIN_EMAILS: 'someone-else@example.com' };
    expect(roleOf({ email: 'nobody@example.com', role: 'user' })).toBe('user');
  });

  it('honors User.role="admin" regardless of ADMIN_EMAILS', () => {
    process.env = { ...ORIGINAL_ENV, ADMIN_EMAILS: '' };
    expect(roleOf({ email: 'a@example.com', role: 'admin' })).toBe('admin');
  });

  it('honors User.role="staff" regardless of ADMIN_EMAILS', () => {
    process.env = { ...ORIGINAL_ENV, ADMIN_EMAILS: '' };
    expect(roleOf({ email: 'a@example.com', role: 'staff' })).toBe('staff');
  });
});
