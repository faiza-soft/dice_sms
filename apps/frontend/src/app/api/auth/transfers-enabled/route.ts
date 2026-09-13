import { createProxyRoute } from '@/lib/proxyRoute';

export const { PATCH } = createProxyRoute({
  PATCH: '/auth/transfers-enabled',
});
