import { createProxyRoute } from '@/lib/proxyRoute';

export const { GET, PUT, PATCH, DELETE } = createProxyRoute({
  GET: '/webhooks/me',
  PUT: '/webhooks/me',
  PATCH: '/webhooks/me',
  DELETE: { path: '/webhooks/me', body: false },
});
