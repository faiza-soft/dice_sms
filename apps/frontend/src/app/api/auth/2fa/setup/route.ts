import { createProxyRoute } from '@/lib/proxyRoute';

export const { POST } = createProxyRoute({
  POST: { path: '/auth/2fa/setup', body: false },
});
