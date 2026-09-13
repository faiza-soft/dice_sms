import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET } = createProxyRoute({
  GET: (req) => `/admin/overview/trend${new URL(req.url).search}`,
});
