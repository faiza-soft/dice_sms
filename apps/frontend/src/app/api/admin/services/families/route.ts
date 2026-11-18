import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, POST } = createProxyRoute({
  GET: { path: () => `/admin/services/families`, body: false },
  POST: '/admin/services/families',
});
