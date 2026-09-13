import { createProxyRoute } from '@/lib/proxyRoute';

export const { PATCH } = createProxyRoute({
  PATCH: { path: (_req, { id }) => `/notifications/${id}/read`, body: false },
});
