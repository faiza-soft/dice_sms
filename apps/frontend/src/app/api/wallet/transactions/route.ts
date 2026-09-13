import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET } = createProxyRoute({
  GET: (req) => `/wallet/transactions${new URL(req.url).search}`,
});
