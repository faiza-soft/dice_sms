import { createProxyRoute } from '@/lib/proxyRoute';

export const { POST } = createProxyRoute({
  POST: { path: (_req, { rentalId }) => `/admin/payments/rentals/${rentalId}/refund`, body: false },
});
