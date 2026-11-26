import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET } = createProxyRoute({
  GET: (req) => `/admin/manual-deposits${new URL(req.url).search}`,
});
