import { createProxyRoute } from '@/lib/proxyRoute';

export const { PATCH } = createProxyRoute({
  PATCH: (_req, { id }) => `/admin/payment-gateways/reviews/${encodeURIComponent(id)}`,
});
