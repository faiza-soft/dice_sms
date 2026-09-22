import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET } = createProxyRoute({
  GET: (req) => `/admin/contact-messages${new URL(req.url).search}`,
});
