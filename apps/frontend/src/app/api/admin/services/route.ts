import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, POST } = createProxyRoute({
  GET: (req) => `/admin/services${new URL(req.url).search}`,
  POST: '/admin/services',
});
