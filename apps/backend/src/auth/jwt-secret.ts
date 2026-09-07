import type { ConfigService } from '@nestjs/config';

const DEV_JWT_SECRET = 'dev-secret-change-me';
const MIN_PRODUCTION_SECRET_LENGTH = 32;

/**
 * All three services (this API, the Next.js frontend, the mobile BFF) trust
 * the same shared secret to sign/verify session JWTs. If it's ever left
 * unset — or equal to this well-known default — in production, anyone can
 * forge a token with role: 'admin'. Mirrors the CORS_ORIGIN fail-loud
 * pattern in main.ts: a missing/default secret throws at boot instead of
 * silently shipping a forgeable auth system.
 */
export function resolveJwtSecret(config: ConfigService): string {
  const secret = config.get<string>('JWT_SECRET', DEV_JWT_SECRET);
  if (process.env.NODE_ENV === 'production') {
    if (secret === DEV_JWT_SECRET) {
      throw new Error(
        'JWT_SECRET must be set to a non-default value in production',
      );
    }
    if (secret.length < MIN_PRODUCTION_SECRET_LENGTH) {
      throw new Error(
        `JWT_SECRET must be at least ${MIN_PRODUCTION_SECRET_LENGTH} characters in production`,
      );
    }
  }
  return secret;
}
