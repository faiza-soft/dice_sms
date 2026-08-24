import { backendFetch } from '@/lib/serverApi';

interface OverviewStats {
  totalUsers: number;
  activeRentals: number;
  todaysRevenueCents: number;
  primaryProvider: { name: string; liveBalanceCents: number; healthStatus: string } | null;
}

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export default async function AdminOverviewPage() {
  const res = await backendFetch('/admin/overview');
  const stats: OverviewStats | null = res.ok ? await res.json() : null;

  const cards = stats
    ? [
        { label: 'Total users', value: stats.totalUsers },
        { label: 'Active rentals', value: stats.activeRentals },
        { label: "Today's revenue", value: formatPrice(stats.todaysRevenueCents) },
        {
          label: 'Primary provider',
          value: stats.primaryProvider
            ? `${stats.primaryProvider.name} (${formatPrice(stats.primaryProvider.liveBalanceCents)})`
            : 'None configured',
        },
      ]
    : [];

  return (
    <div>
      <h1 className="text-xl font-semibold mb-6">Admin Overview</h1>
      {!stats && <p className="text-white/50 text-sm">Could not load stats — are you logged in as an admin?</p>}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded border border-white/10 p-4">
            <p className="text-2xl font-bold">{c.value}</p>
            <p className="text-xs text-white/50 mt-1">{c.label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
