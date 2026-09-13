import { createProxyRoute } from '@/lib/proxyRoute';

export const { POST } = createProxyRoute({
  POST: '/wallet/transfer',
});
