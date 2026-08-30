import { backendFetch } from '@/lib/serverApi';
import { StatCard } from '@/components/StatCard';
import { LayersIcon, PhoneIcon, TrendingUpIcon, UsersIcon } from '@/components/icons';
import { formatPrice } from '@/lib/format';

interface OverviewStats {
  totalUsers: number;
  activeRentals: number;
  todaysRevenueCents: number;
  primaryProvider: { name: string; liveBalanceCents: number; healthStatus: string } | null;
}

export default async function AdminOverviewPage() {
  const res = await backendFetch('/admin/overview');
  const stats: OverviewStats | null = res.ok ? await res.json() : null;

  if (!stats) {
    return <p className="text-slate-500 text-sm">Could not load stats — are you logged in as an admin?</p>;
  }

  const cards = [
    { label: 'Total users', value: String(stats.totalUsers), icon: <UsersIcon width={18} height={18} /> },
    { label: 'Active rentals', value: String(stats.activeRentals), icon: <PhoneIcon width={18} height={18} /> },
    { label: "Today's revenue", value: formatPrice(stats.todaysRevenueCents), icon: <TrendingUpIcon width={18} height={18} /> },
    {
      label: 'Primary provider',
      value: stats.primaryProvider ? stats.primaryProvider.name : 'None configured',
      subtext: stats.primaryProvider ? `${formatPrice(stats.primaryProvider.liveBalanceCents)} live balance` : undefined,
      icon: <LayersIcon width={18} height={18} />,
    },
  ];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Overview</h1>
        <p className="mt-1 text-sm text-slate-500">Platform-wide stats at a glance.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <StatCard key={c.label} label={c.label} value={c.value} subtext={c.subtext} icon={c.icon} />
        ))}
      </div>
    </div>
  );
}
