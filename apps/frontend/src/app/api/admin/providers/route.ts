import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, POST } = createProxyRoute({
  GET: (req) => `/admin/providers${new URL(req.url).search}`,
  POST: '/admin/providers',
});
