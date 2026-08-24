import { backendFetch } from '@/lib/serverApi';

interface Rental {
  id: string;
  serviceName: string;
  phoneNumber: string;
  code: string | null;
  status: string;
  costCents: number;
  expiresAt: string;
}

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export default async function HistoryPage() {
  const res = await backendFetch('/rentals');
  const rentals: Rental[] = res.ok ? await res.json() : [];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-1">Rental History</h1>
      <p className="text-white/60 text-sm mb-6">The last 50 rentals on this account.</p>
      <table className="w-full text-sm">
        <thead className="text-left text-white/50">
          <tr>
            <th className="pb-2">Service</th>
            <th className="pb-2">Phone</th>
            <th className="pb-2">Code</th>
            <th className="pb-2">Price</th>
            <th className="pb-2">Status</th>
            <th className="pb-2">Expires At</th>
          </tr>
        </thead>
        <tbody>
          {rentals.map((r) => (
            <tr key={r.id} className="border-t border-white/10">
              <td className="py-2">{r.serviceName}</td>
              <td className="py-2">+{r.phoneNumber}</td>
              <td className="py-2">{r.code ?? '—'}</td>
              <td className="py-2">{formatPrice(r.costCents)}</td>
              <td className="py-2">{r.status}</td>
              <td className="py-2">{new Date(r.expiresAt).toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
