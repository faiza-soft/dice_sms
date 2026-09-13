import { createProxyRoute } from '@/lib/proxyRoute';

export const { DELETE } = createProxyRoute({
  DELETE: (_req, { id }) => `/admin/settings/admins/${id}`,
});
