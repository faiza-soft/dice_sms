import { createProxyRoute } from '@/lib/proxyRoute';

/**
 * Lets /login/verify get a fresh code without going back through /login —
 * unauthenticated, like verify-login's own route, since there's no session
 * cookie yet at this point in the flow either.
 */
export const { POST } = createProxyRoute({
  POST: '/auth/2fa/resend-login-code',
});
