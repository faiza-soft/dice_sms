import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, PUT } = createProxyRoute({
  GET: '/admin/payment-gateways/cryptomus',
  PUT: '/admin/payment-gateways/cryptomus',
});
