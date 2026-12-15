import { backendFetch } from '@/lib/serverApi';
import { AdminPaymentGatewaysClient } from '@/components/admin/AdminPaymentGatewaysClient';

export default async function AdminPaymentGatewaysPage() {
  const [configRes, reviewsRes] = await Promise.all([
    backendFetch('/admin/payment-gateways/cryptomus'),
    backendFetch('/admin/payment-gateways/reviews'),
  ]);

  return (
    <AdminPaymentGatewaysClient
      initialConfig={configRes.ok ? await configRes.json() : null}
      initialReviews={reviewsRes.ok ? await reviewsRes.json() : null}
    />
  );
}
