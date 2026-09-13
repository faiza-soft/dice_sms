import { createProxyRoute } from '@/lib/proxyRoute';

export const { PATCH } = createProxyRoute({
  PATCH: (_req, { id }) => `/rentals/${id}/auto-renew`,
});
