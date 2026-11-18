import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET } = createProxyRoute({
  GET: { path: (_req, { id }) => `/admin/services/${id}/family`, body: false },
});
