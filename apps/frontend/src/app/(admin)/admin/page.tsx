import { backendFetch } from '@/lib/serverApi';
import { StatCard } from '@/components/StatCard';
import { LayersIcon, PhoneIcon, TrendingUpIcon, UsersIcon } from '@/components/icons';
import { formatPrice } from '@/lib/format';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { AdminActivityChart } from '@/components/admin/AdminActivityChart';

interface OverviewStats {
  totalUsers: number;
  activeRentals: number;
  todaysRevenueCents: number;
  primaryProvider: { name: string; liveBalanceCents: number; healthStatus: string } | null;
}

interface OverviewTrend {
  days: number;
  points: { date: string; revenueCents: number; rentalCount: number }[];
}

const EMPTY_TREND: OverviewTrend = { days: 7, points: [] };

export default async function AdminOverviewPage() {
  const [statsRes, trendRes] = await Promise.all([backendFetch('/admin/overview'), backendFetch('/admin/overview/trend?days=7')]);
  const stats: OverviewStats | null = statsRes.ok ? await statsRes.json() : null;
  const trend: OverviewTrend = trendRes.ok ? await trendRes.json() : EMPTY_TREND;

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
      <DashboardPageHeader title="Overview" subtitle="Platform-wide stats at a glance." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <StatCard key={c.label} label={c.label} value={c.value} subtext={c.subtext} icon={c.icon} />
        ))}
      </div>

      <div className="mt-4">
        <AdminActivityChart initialTrend={trend} />
      </div>
    </div>
  );
}
