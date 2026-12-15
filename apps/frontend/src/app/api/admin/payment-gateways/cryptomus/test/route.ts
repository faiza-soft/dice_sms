import { createProxyRoute } from '@/lib/proxyRoute';

export const { POST } = createProxyRoute({
  POST: '/admin/payment-gateways/cryptomus/test',
});
