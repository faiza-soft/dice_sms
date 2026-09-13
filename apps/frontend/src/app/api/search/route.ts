import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET } = createProxyRoute({
  GET: (req) => `/search?q=${encodeURIComponent(req.nextUrl.searchParams.get('q') ?? '')}`,
});
