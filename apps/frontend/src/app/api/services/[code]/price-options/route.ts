import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET } = createProxyRoute({
  GET: { path: (_req, { code }) => `/services/${code}/price-options`, body: false },
});
