import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET } = createProxyRoute({
  GET: (req) => `/admin/referrals${new URL(req.url).search}`,
});
