import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, POST } = createProxyRoute({
  GET: (req) => `/admin/faq${new URL(req.url).search}`,
  POST: '/admin/faq',
});
