import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, POST } = createProxyRoute({
  GET: { path: '/bookmarks', body: false },
  POST: { path: '/bookmarks' },
});
