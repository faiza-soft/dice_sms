import { backendFetch } from '@/lib/serverApi';
import { RentNumberButton } from '@/components/dashboard/RentNumberButton';
import { DashboardStats } from '@/components/dashboard/DashboardStats';
import { ActiveRentalsTable } from '@/components/dashboard/ActiveRentalsTable';
import { RecentActivity } from '@/components/dashboard/RecentActivity';
import type { Rental, ServiceOption, WalletData } from '@/lib/dashboardFormat';

const CORE_API_URL_PUBLIC = process.env.CORE_API_URL ?? 'http://backend:3000';

/**
 * Server Component: fetches everything the dashboard needs once, up front,
 * then hands it to focused Client Components as initial state — each owns
 * only the polling it actually needs (rentals table + stats poll rentals,
 * recent activity + stats poll wallet), instead of one large client
 * component doing all the fetching, state, and rendering itself.
 */
export default async function DashboardPage() {
  const [rentalsRes, walletRes, servicesRes, meRes] = await Promise.all([
    backendFetch('/rentals'),
    backendFetch('/wallet'),
    fetch(`${CORE_API_URL_PUBLIC}/services`, { cache: 'no-store' }),
    backendFetch('/auth/me'),
  ]);

  const rentals: Rental[] = rentalsRes.ok ? await rentalsRes.json() : [];
  const wallet: WalletData | null = walletRes.ok ? await walletRes.json() : null;
  const services: ServiceOption[] = servicesRes.ok ? await servicesRes.json() : [];
  const me: { referredCount?: number } | null = meRes.ok ? await meRes.json() : null;
  const referredCount = me?.referredCount ?? 0;

  return (
    <div>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500">Your live rentals, wallet, and recent activity at a glance.</p>
        </div>
        <RentNumberButton services={services} />
      </div>

      <DashboardStats initialRentals={rentals} initialWallet={wallet} referredCount={referredCount} />
      <ActiveRentalsTable initialRentals={rentals} />
      <RecentActivity initialWallet={wallet} />
    </div>
  );
}
