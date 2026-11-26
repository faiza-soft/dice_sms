import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, POST } = createProxyRoute({
  GET: '/wallet/manual-deposits',
  POST: '/wallet/manual-deposits',
});
