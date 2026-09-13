import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, PUT } = createProxyRoute({
  GET: '/admin/settings',
  PUT: '/admin/settings/general',
});
