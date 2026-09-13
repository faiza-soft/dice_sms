import { createProxyRoute } from '@/lib/proxyRoute';

export const { POST } = createProxyRoute({
  POST: { path: '/auth/api-key/regenerate', body: false },
});
