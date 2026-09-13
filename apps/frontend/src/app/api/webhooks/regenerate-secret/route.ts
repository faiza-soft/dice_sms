import { createProxyRoute } from '@/lib/proxyRoute';

export const { POST } = createProxyRoute({
  POST: { path: '/webhooks/me/regenerate-secret', body: false },
});
