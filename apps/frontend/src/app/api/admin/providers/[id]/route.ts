import { createProxyRoute } from '@/lib/proxyRoute';

export const { PATCH, DELETE } = createProxyRoute({
  PATCH: (_req, { id }) => `/admin/providers/${id}`,
  DELETE: (_req, { id }) => `/admin/providers/${id}`,
});
