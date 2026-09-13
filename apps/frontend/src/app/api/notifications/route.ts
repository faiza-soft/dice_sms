import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET } = createProxyRoute({
  GET: (req) => `/notifications${req.nextUrl.search}`,
});
