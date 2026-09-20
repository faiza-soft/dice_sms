import { backendFetch } from '@/lib/serverApi';
import { RentNumberButton } from '@/components/dashboard/RentNumberButton';
import { DashboardStats } from '@/components/dashboard/DashboardStats';
import { ActiveRentalsTable } from '@/components/dashboard/ActiveRentalsTable';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import type { Rental, ServiceOption, WalletData } from '@/lib/dashboardFormat';
import type { Paginated } from '@/lib/pagination';

const CORE_API_URL_PUBLIC = process.env.CORE_API_URL ?? 'http://backend:3000';
const ACTIVE_TABLE_PAGE_SIZE = 6;

/**
 * Server Component: fetches everything the dashboard needs once, up front,
 * then hands it to focused Client Components as initial state — each owns
 * only the polling it actually needs, instead of one large client component
 * doing all the fetching, state, and rendering itself.
 */
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ service?: string }>;
}) {
  const [rentalsRes, activeHistoryRes, walletRes, servicesRes, meRes, { service }] = await Promise.all([
    backendFetch('/rentals'),
    backendFetch(`/rentals/history?status=WAITING,RECEIVED&limit=${ACTIVE_TABLE_PAGE_SIZE}`),
    backendFetch('/wallet'),
    fetch(`${CORE_API_URL_PUBLIC}/services`, { cache: 'no-store' }),
    backendFetch('/auth/me'),
    searchParams,
  ]);

  const rentals: Rental[] = rentalsRes.ok ? await rentalsRes.json() : [];
  const activeHistory: Paginated<Rental> = activeHistoryRes.ok
    ? await activeHistoryRes.json()
    : { items: [], total: 0, page: 1, limit: ACTIVE_TABLE_PAGE_SIZE, pageCount: 1 };
  const wallet: WalletData | null = walletRes.ok ? await walletRes.json() : null;
  const services: ServiceOption[] = servicesRes.ok ? await servicesRes.json() : [];
  const me: { referredCount?: number } | null = meRes.ok ? await meRes.json() : null;
  const referredCount = me?.referredCount ?? 0;

  return (
    <div>
      <DashboardPageHeader
        title="Dashboard"
        subtitle="Overview of your account activity, active rentals, and verification usage."
        action={<RentNumberButton services={services} initialServiceCode={service} autoOpen={!!service} />}
      />

      <DashboardStats initialRentals={rentals} initialWallet={wallet} referredCount={referredCount} />
      <ActiveRentalsTable initialRentals={rentals} initialHistory={activeHistory} />
    </div>
  );
}
