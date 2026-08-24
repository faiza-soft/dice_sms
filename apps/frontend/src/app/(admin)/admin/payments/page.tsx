import { backendFetch } from '@/lib/serverApi';

interface AdminTransaction {
  id: string;
  type: string;
  amountCents: number;
  balanceAfterCents: number;
  createdAt: string;
  user: { email: string };
}

function formatPrice(cents: number) {
  const sign = cents < 0 ? '-' : '';
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

export default async function AdminPaymentsPage() {
  const res = await backendFetch('/admin/payments');
  const transactions: AdminTransaction[] = res.ok ? await res.json() : [];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-6">Payments</h1>
      <table className="w-full text-sm">
        <thead className="text-left text-white/50">
          <tr>
            <th className="pb-2">User</th>
            <th className="pb-2">Type</th>
            <th className="pb-2">Amount</th>
            <th className="pb-2">Balance After</th>
            <th className="pb-2">Date</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((tx) => (
            <tr key={tx.id} className="border-t border-white/10">
              <td className="py-2">{tx.user.email}</td>
              <td className="py-2">{tx.type}</td>
              <td className="py-2">{formatPrice(tx.amountCents)}</td>
              <td className="py-2">{formatPrice(tx.balanceAfterCents)}</td>
              <td className="py-2">{new Date(tx.createdAt).toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
