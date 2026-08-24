import { jwtVerify } from 'jose';

export type Role = 'user' | 'admin';

export interface SessionClaims {
  sub: string; // user id
  email: string;
  role: Role;
}

/**
 * The NestJS backend issues this JWT on login (see apps/backend AuthModule) and
 * the frontend stores it in an httpOnly `odosms_token` cookie. Verification here
 * uses the same shared secret so middleware (edge runtime) can check the role
 * claim without a round-trip to the API on every request.
 */
export async function verifySessionToken(token: string): Promise<SessionClaims | null> {
  try {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET ?? 'dev-secret-change-me');
    const { payload } = await jwtVerify(token, secret);
    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') return null;
    if (payload.role !== 'user' && payload.role !== 'admin') return null;
    return { sub: payload.sub, email: payload.email, role: payload.role };
  } catch {
    return null;
  }
}

export const SESSION_COOKIE_NAME = 'odosms_token';
