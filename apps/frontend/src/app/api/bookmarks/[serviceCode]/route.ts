import { createProxyRoute } from '@/lib/proxyRoute';

export const { DELETE } = createProxyRoute({
  DELETE: { path: (_req, { serviceCode }) => `/bookmarks/${serviceCode}`, body: false },
});
