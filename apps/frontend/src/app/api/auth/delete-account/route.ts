import { createProxyRoute } from '@/lib/proxyRoute';

export const { POST } = createProxyRoute({
  POST: '/auth/delete-account',
});
