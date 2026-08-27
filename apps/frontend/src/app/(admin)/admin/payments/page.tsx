import { backendFetch } from '@/lib/serverApi';
import { AdminPaymentsClient } from '@/components/admin/AdminPaymentsClient';

interface AdminTransaction {
  id: string;
  type: string;
  amountCents: number;
  balanceAfterCents: number;
  createdAt: string;
  user: { email: string };
}

export default async function AdminPaymentsPage() {
  const res = await backendFetch('/admin/payments');
  const transactions: AdminTransaction[] = res.ok ? await res.json() : [];

  return <AdminPaymentsClient transactions={transactions} />;
}
