import { createProxyRoute } from '@/lib/proxyRoute';

export const { PUT } = createProxyRoute({
  PUT: (_req, { slug }) => `/admin/pages/${slug}`,
});
