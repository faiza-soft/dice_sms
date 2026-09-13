import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET } = createProxyRoute({
  GET: (req) => `/admin/payments${new URL(req.url).search}`,
});
