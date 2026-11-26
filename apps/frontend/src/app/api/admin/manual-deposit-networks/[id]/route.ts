import { createProxyRoute } from '@/lib/proxyRoute';

export const { PATCH, DELETE } = createProxyRoute({
  PATCH: (_req, { id }) => `/admin/manual-deposit-networks/${id}`,
  DELETE: (_req, { id }) => `/admin/manual-deposit-networks/${id}`,
});
