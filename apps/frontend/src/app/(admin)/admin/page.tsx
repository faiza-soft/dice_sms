import { backendFetch } from '@/lib/serverApi';
import { StatCard } from '@/components/StatCard';
import { CheckIcon, PhoneIcon, TrendingUpIcon, UsersIcon } from '@/components/icons';
import { formatPrice } from '@/lib/format';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { AdminActivityChart } from '@/components/admin/AdminActivityChart';
import { AdminRecentActivity } from '@/components/admin/AdminRecentActivity';

interface OverviewStats {
  totalUsers: number;
  activeRentals: number;
  todaysRevenueCents: number;
  rentalSuccessRate: number | null;
  recentActivity: { id: string; type: string; amountCents: number; createdAt: string; userEmail: string }[];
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
    return <p className="text-slate-500 text-sm dark:text-slate-400">Could not load stats — are you logged in as an admin?</p>;
  }

  return (
    <div>
      <DashboardPageHeader title="Overview" subtitle="Platform-wide stats at a glance." />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Users" value={String(stats.totalUsers)} icon={<UsersIcon width={18} height={18} />} accent="indigo" />
        <StatCard label="Active Rentals" value={String(stats.activeRentals)} icon={<PhoneIcon width={18} height={18} />} accent="sky" />
        <StatCard
          label="Today's Revenue"
          value={formatPrice(stats.todaysRevenueCents)}
          icon={<TrendingUpIcon width={18} height={18} />}
          accent="emerald"
        />
        <StatCard
          label="Rental Success Rate"
          value={stats.rentalSuccessRate !== null ? `${stats.rentalSuccessRate}%` : '—'}
          subtext="Received a code, last 30 days"
          icon={<CheckIcon width={18} height={18} />}
          accent="amber"
        />
      </div>

      <div className="mt-4">
        <AdminActivityChart initialTrend={trend} />
      </div>

      <div className="mt-4">
        <AdminRecentActivity activity={stats.recentActivity} />
      </div>
    </div>
  );
}
