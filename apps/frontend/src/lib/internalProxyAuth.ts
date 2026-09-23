const DEV_INTERNAL_PROXY_SECRET = 'dev-internal-secret-change-me';

/**
 * Shared with the NestJS backend (see apps/backend/src/auth/internal-proxy-secret.ts)
 * — proves to auth.controller.ts's signup()/googleLogin() that the
 * X-Client-IP header sent alongside this really came from this app's own
 * proxy routes, not an arbitrary caller hitting the backend directly and
 * spoofing that header to dodge the self-referral fraud check. Same
 * fail-loud-in-production pattern as resolveJwtSecret in lib/auth.ts.
 */
function resolveInternalProxySecret(): string {
  const secret = process.env.INTERNAL_PROXY_SECRET ?? DEV_INTERNAL_PROXY_SECRET;
  if (process.env.NODE_ENV === 'production' && secret === DEV_INTERNAL_PROXY_SECRET) {
    throw new Error('INTERNAL_PROXY_SECRET must be set to a non-default value in production');
  }
  return secret;
}

/** Spread into the headers of any backendFetchRaw call that also sends X-Client-IP. */
export function internalProxySecretHeader(): Record<string, string> {
  return { 'X-Internal-Proxy-Secret': resolveInternalProxySecret() };
}
