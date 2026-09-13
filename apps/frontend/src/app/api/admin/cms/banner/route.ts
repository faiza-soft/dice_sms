import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, PUT } = createProxyRoute({
  GET: '/admin/cms/banner',
  PUT: '/admin/cms/banner',
});
