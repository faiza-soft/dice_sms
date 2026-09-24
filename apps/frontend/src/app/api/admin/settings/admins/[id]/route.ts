import { createProxyRoute } from '@/lib/proxyRoute';

export const { PATCH, DELETE } = createProxyRoute({
  PATCH: (_req, { id }) => `/admin/settings/admins/${id}`,
  DELETE: (_req, { id }) => `/admin/settings/admins/${id}`,
});
