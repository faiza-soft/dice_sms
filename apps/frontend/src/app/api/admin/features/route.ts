import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, POST } = createProxyRoute({
  GET: (req) => `/admin/features${new URL(req.url).search}`,
  POST: '/admin/features',
});
