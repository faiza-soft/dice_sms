import { createProxyRoute } from '@/lib/proxyRoute';

export const { POST } = createProxyRoute({
  POST: (_req, { id }) => `/admin/contact-messages/${id}/reply`,
});
