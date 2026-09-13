import { createProxyRoute } from '@/lib/proxyRoute';

export const { POST } = createProxyRoute({
  POST: { path: (_req, { id }) => `/admin/providers/${id}/verify-health`, body: false },
});
