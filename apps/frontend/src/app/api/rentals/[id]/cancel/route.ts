import { createProxyRoute } from '@/lib/proxyRoute';

export const { POST } = createProxyRoute({
  POST: { path: (_req, { id }) => `/rentals/${id}/cancel`, body: false },
});
