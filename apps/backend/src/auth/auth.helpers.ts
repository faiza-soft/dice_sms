import { createHash, randomBytes, randomInt } from 'crypto';
import type { JwtService } from '@nestjs/jwt';
import type { JwtPayload, UserRole } from './jwt-payload';

export function hashApiKey(rawKey: string): string {
  // API keys are high-entropy random tokens, not user-chosen passwords, so a
  // fast deterministic hash (for an O(1) unique-index lookup by hash) is the
  // right tool here — argon2 is for passwords, not for this.
  return createHash('sha256').update(rawKey).digest('hex');
}

/**
 * Short referral code people can actually read out or type by hand — 8
 * uppercase hex characters (e.g. "A3F92B7C"). Uppercase hex has no O/I/L,
 * so it can't be misread as 0/1, which matters now that the signup form
 * offers a code input rather than only accepting ?ref= links.
 */
export function generateReferralCode(): string {
  return randomBytes(4).toString('hex').toUpperCase();
}

/**
 * The 6-digit code emailed alongside the verification link. Kept numeric and
 * short because it exists to be read off a phone and typed — the link is the
 * high-entropy path; this one leans on being single-use, 24-hour-lived,
 * scoped to one signed-in account, and rate-limited at the endpoint.
 */
export function generateVerificationCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/**
 * `User.role` (DB) is the day-to-day way admins are managed, via
 * /admin/settings — see admin-settings.service.ts. ADMIN_EMAILS stays as a
 * permanent break-glass fallback on top of it (OR'd in below): a bad DB
 * state or an accidentally-revoked account can never fully lock out
 * whoever controls the deployment's env vars. Staff has no such
 * fallback — it's a lower-privilege, DB-only role.
 */
export function roleOf(user: { email: string; role: UserRole }): UserRole {
  if (user.role === 'admin') return 'admin';
  if (user.role === 'staff') return 'staff';
  const adminEmails = (process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return adminEmails.includes(user.email.toLowerCase()) ? 'admin' : 'user';
}

/**
 * Shared by every service that issues a session (SessionService,
 * TwoFactorService) — a plain function taking `jwt` as a parameter, not a
 * class method on either service, specifically so neither has to inject the
 * other just to issue a token. SessionService.login() needs
 * TwoFactorService (to trigger a 2FA challenge); TwoFactorService's own
 * verify/enable/disable flows need to issue a session afterward — two
 * services injecting each other is a circular dependency NestJS can't
 * resolve without forwardRef(), which is itself a sign the boundary is
 * drawn wrong. This avoids the cycle entirely.
 */
export function issueSession(
  jwt: JwtService,
  user: {
    id: string;
    email: string;
    tokenVersion: number;
    emailVerifiedAt: Date | null;
  },
  role: UserRole,
) {
  const payload: JwtPayload = {
    sub: user.id,
    email: user.email,
    role,
    tokenVersion: user.tokenVersion,
    emailVerified: user.emailVerifiedAt !== null,
  };
  const accessToken = jwt.sign(payload);
  return { accessToken, user: { id: user.id, email: user.email, role } };
}
