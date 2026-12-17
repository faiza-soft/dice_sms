import type { ConfigService } from '@nestjs/config';
import { timingSafeEqual } from 'crypto';

const DEV_INTERNAL_PROXY_SECRET = 'dev-internal-secret-change-me';
const MIN_PRODUCTION_SECRET_LENGTH = 32;

/**
 * Shared with the Next.js frontend (see apps/frontend/src/lib/internalProxyAuth.ts)
 * — proves a request carrying X-Client-IP (signup) genuinely
 * came from the frontend's own proxy, not an arbitrary caller hitting this
 * backend directly and spoofing that header to dodge auth.controller.ts's
 * self-referral fraud check. Mirrors resolveJwtSecret's exact
 * fail-loud-in-production pattern (see jwt-secret.ts).
 */
export function resolveInternalProxySecret(config: ConfigService): string {
  const secret = config.get<string>(
    'INTERNAL_PROXY_SECRET',
    DEV_INTERNAL_PROXY_SECRET,
  );
  if (process.env.NODE_ENV === 'production') {
    if (secret === DEV_INTERNAL_PROXY_SECRET) {
      throw new Error(
        'INTERNAL_PROXY_SECRET must be set to a non-default value in production',
      );
    }
    if (secret.length < MIN_PRODUCTION_SECRET_LENGTH) {
      throw new Error(
        `INTERNAL_PROXY_SECRET must be at least ${MIN_PRODUCTION_SECRET_LENGTH} characters in production`,
      );
    }
  }
  return secret;
}

/**
 * The visitor's address as reported by this app's own Next.js proxy, or
 * undefined when the secret sent with it is missing or wrong — this backend
 * is reachable directly too, where anyone could set X-Client-IP.
 */
export function trustedClientIp(
  config: ConfigService,
  clientIp: string | undefined,
  proxySecret: string | undefined,
): string | undefined {
  if (!clientIp || !proxySecret) return undefined;
  const expected = Buffer.from(resolveInternalProxySecret(config));
  const actual = Buffer.from(proxySecret);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return undefined;
  }
  return clientIp;
}
