import { createProxyRoute } from '@/lib/proxyRoute';

export const { PATCH } = createProxyRoute({
  PATCH: { path: '/notifications/read-all', body: false },
});
