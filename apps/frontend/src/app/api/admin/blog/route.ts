import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, POST } = createProxyRoute({
  GET: (req) => `/admin/blog${new URL(req.url).search}`,
  POST: '/admin/blog',
});
