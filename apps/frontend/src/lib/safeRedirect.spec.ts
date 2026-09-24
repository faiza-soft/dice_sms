import { resolveSafeRedirect } from './safeRedirect';

/**
 * ADR-008 regression coverage — the actual bug: LoginForm, TwoFactorVerifyForm,
 * and GoogleSignInButton each independently did
 * `redirect && (isAdminArea ? redirect.startsWith('/admin') : !redirect.startsWith('/admin'))`
 * — for a non-admin user, an absolute external URL like
 * 'https://evil.example/foo' doesn't start with '/admin', so `!false`
 * makes it "allowed" and it was handed straight to router.push(). Open
 * redirect (CWE-601): a real login on the real domain, then bounced to an
 * attacker's page immediately after — good phishing-followup material.
 */
describe('resolveSafeRedirect', () => {
  it('returns the fallback when redirect is null', () => {
    expect(resolveSafeRedirect(null, false, '/dashboard')).toBe('/dashboard');
  });

  it('allows a genuine same-area internal path', () => {
    expect(resolveSafeRedirect('/rentals', false, '/dashboard')).toBe('/rentals');
    expect(resolveSafeRedirect('/admin/users', true, '/admin')).toBe('/admin/users');
  });

  it('falls back to the area default when redirect points at the wrong area', () => {
    expect(resolveSafeRedirect('/admin/users', false, '/dashboard')).toBe('/dashboard');
    expect(resolveSafeRedirect('/rentals', true, '/admin')).toBe('/admin');
  });

  it('rejects an absolute external URL instead of navigating to it', () => {
    expect(resolveSafeRedirect('https://evil.example/foo', false, '/dashboard')).toBe(
      '/dashboard',
    );
    expect(resolveSafeRedirect('http://evil.example', true, '/admin')).toBe('/admin');
  });

  it('rejects a protocol-relative URL (//evil.example)', () => {
    expect(resolveSafeRedirect('//evil.example', false, '/dashboard')).toBe('/dashboard');
  });

  it('rejects a backslash-prefixed URL some browsers normalize to a slash', () => {
    expect(resolveSafeRedirect('/\\evil.example', false, '/dashboard')).toBe('/dashboard');
  });

  it('rejects a bare protocol-less string that is not a relative path', () => {
    expect(resolveSafeRedirect('evil.example', false, '/dashboard')).toBe('/dashboard');
  });
});
