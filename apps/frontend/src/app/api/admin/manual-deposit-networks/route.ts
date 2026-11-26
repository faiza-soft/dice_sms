import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, POST } = createProxyRoute({
  GET: '/admin/manual-deposit-networks',
  POST: '/admin/manual-deposit-networks',
});
