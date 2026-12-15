import { createProxyRoute } from '@/lib/proxyRoute';

export const { PATCH } = createProxyRoute({
  PATCH: '/admin/payment-gateways/cryptomus/active',
});
