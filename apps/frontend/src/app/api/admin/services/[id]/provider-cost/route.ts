import { createProxyRoute } from '@/lib/proxyRoute';

export const { PATCH } = createProxyRoute({
  PATCH: (_req, { id }) => `/admin/services/${id}/provider-cost`,
});
