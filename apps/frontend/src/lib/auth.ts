import { jwtVerify } from 'jose';

export type Role = 'user' | 'staff' | 'admin';

export interface SessionClaims {
  sub: string; // user id
  email: string;
  role: Role;
  /** Unix seconds — lets proxy.ts decide when a token is close enough to its 7-day expiry to silently refresh. */
  exp: number;
  /**
   * Undefined on tokens issued before this claim existed, which stay valid
   * for up to 7 days — proxy.ts reads that as "unknown" and lets the request
   * through rather than bouncing everyone already signed in to the
   * verification page.
   */
  emailVerified?: boolean;
}

const DEV_JWT_SECRET = 'dev-secret-change-me';

/**
 * Same shared secret as the NestJS backend and mobile BFF — if it's ever
 * left unset (or equal to the well-known default) in production, anyone
 * can forge a token with role: 'admin' and pass this check. Fails loudly at
 * request time instead of silently trusting the default.
 */
function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET ?? DEV_JWT_SECRET;
  if (process.env.NODE_ENV === 'production' && secret === DEV_JWT_SECRET) {
    throw new Error('JWT_SECRET must be set to a non-default value in production');
  }
  return secret;
}

/**
 * The NestJS backend issues this JWT on login (see apps/backend AuthModule) and
 * the frontend stores it in an httpOnly `odosms_token` cookie. Verification here
 * uses the same shared secret so middleware (edge runtime) can check the role
 * claim without a round-trip to the API on every request.
 */
export async function verifySessionToken(token: string): Promise<SessionClaims | null> {
  // Deliberately outside the try/catch below: a misconfigured secret must
  // surface as a hard error, not get swallowed into "treat as logged out".
  const secret = new TextEncoder().encode(resolveJwtSecret());
  try {
    const { payload } = await jwtVerify(token, secret);
    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') return null;
    if (payload.role !== 'user' && payload.role !== 'staff' && payload.role !== 'admin') return null;
    if (typeof payload.exp !== 'number') return null;
    return {
      sub: payload.sub,
      email: payload.email,
      role: payload.role,
      exp: payload.exp,
      emailVerified: typeof payload.emailVerified === 'boolean' ? payload.emailVerified : undefined,
    };
  } catch {
    return null;
  }
}

export const SESSION_COOKIE_NAME = 'odosms_token';
