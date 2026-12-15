import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET } = createProxyRoute({
  GET: (_req, { id }) => `/wallet/deposit/${encodeURIComponent(id)}`,
});
