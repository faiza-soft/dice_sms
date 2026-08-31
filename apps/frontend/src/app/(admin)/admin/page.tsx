import { backendFetch } from '@/lib/serverApi';
import { StatCard } from '@/components/StatCard';
import { CheckIcon, LayersIcon, MessageSquareIcon, PhoneIcon, TrendingUpIcon, UsersIcon } from '@/components/icons';
import { formatPrice } from '@/lib/format';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { AdminActivityChart } from '@/components/admin/AdminActivityChart';
import { AdminRecentActivity } from '@/components/admin/AdminRecentActivity';
import { AdminProviderHealth } from '@/components/admin/AdminProviderHealth';

interface OverviewStats {
  totalUsers: number;
  activeRentals: number;
  todaysRevenueCents: number;
  primaryProvider: { name: string; liveBalanceCents: number; healthStatus: string } | null;
  newUsersThisWeek: number;
  pendingSuggestions: number;
  rentalSuccessRate: number | null;
  recentActivity: { id: string; type: string; amountCents: number; createdAt: string; userEmail: string }[];
  providers: { id: string; name: string; isActive: boolean; healthStatus: string; liveBalanceCents: number }[];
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

  const cards: {
    label: string;
    value: string;
    subtext?: string;
    subtextTone?: 'neutral' | 'positive';
    icon: React.ReactNode;
    href?: string;
  }[] = [
    { label: 'Total users', value: String(stats.totalUsers), icon: <UsersIcon width={18} height={18} /> },
    { label: 'Active rentals', value: String(stats.activeRentals), icon: <PhoneIcon width={18} height={18} /> },
    { label: "Today's revenue", value: formatPrice(stats.todaysRevenueCents), icon: <TrendingUpIcon width={18} height={18} /> },
    {
      label: 'Primary provider',
      value: stats.primaryProvider ? stats.primaryProvider.name : 'None configured',
      subtext: stats.primaryProvider ? `${formatPrice(stats.primaryProvider.liveBalanceCents)} live balance` : undefined,
      icon: <LayersIcon width={18} height={18} />,
    },
    { label: 'New Users (7d)', value: String(stats.newUsersThisWeek), subtext: 'Signed up in the last 7 days', icon: <UsersIcon width={18} height={18} /> },
    {
      label: 'Pending Suggestions',
      value: String(stats.pendingSuggestions),
      subtext: stats.pendingSuggestions > 0 ? 'Needs review' : undefined,
      subtextTone: stats.pendingSuggestions > 0 ? ('positive' as const) : undefined,
      icon: <MessageSquareIcon width={18} height={18} />,
      href: '/admin/suggestions?status=pending',
    },
    {
      label: 'Rental Success Rate',
      value: stats.rentalSuccessRate !== null ? `${stats.rentalSuccessRate}%` : '—',
      subtext: 'Received a code, last 30 days',
      icon: <CheckIcon width={18} height={18} />,
    },
  ];

  return (
    <div>
      <DashboardPageHeader title="Overview" subtitle="Platform-wide stats at a glance." />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <StatCard
            key={c.label}
            label={c.label}
            value={c.value}
            subtext={c.subtext}
            subtextTone={c.subtextTone}
            icon={c.icon}
            href={c.href}
          />
        ))}
      </div>

      <div className="mt-4">
        <AdminActivityChart initialTrend={trend} />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
        <AdminRecentActivity activity={stats.recentActivity} />
        <AdminProviderHealth providers={stats.providers} />
      </div>
    </div>
  );
}
