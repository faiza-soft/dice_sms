import { backendFetch } from '@/lib/serverApi';
import { RentalsClient } from '@/components/RentalsClient';
import { RentNumberButton } from '@/components/dashboard/RentNumberButton';
import type { Rental, ServiceOption } from '@/lib/dashboardFormat';
import { DEFAULT_PAGE_SIZE, DEFAULT_TAB_KEY, EMPTY_STATUS_COUNTS, PAGE_SIZES, STATUS_TABS, buildHistoryQuery } from '@/lib/rentalTabs';
import { COUNTRY_OPTIONS } from '@/lib/phoneCountry';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';
const EMPTY_HISTORY = { items: [], total: 0, page: 1, limit: DEFAULT_PAGE_SIZE, pageCount: 1, statusCounts: EMPTY_STATUS_COUNTS };
const KNOWN_COUNTRY_VALUES = new Set(COUNTRY_OPTIONS.map((c) => c.value));

export default async function RentalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawTab = typeof sp.tab === 'string' ? sp.tab : undefined;
  const tabKey = STATUS_TABS.some((t) => t.key === rawTab) ? rawTab! : DEFAULT_TAB_KEY;
  const page = Math.max(1, Number(sp.page) || 1);
  const rawLimit = Number(sp.limit);
  const limit = (PAGE_SIZES as readonly number[]).includes(rawLimit) ? rawLimit : DEFAULT_PAGE_SIZE;
  const search = typeof sp.search === 'string' ? sp.search : '';
  const rawCountry = typeof sp.country === 'string' ? sp.country : '';
  const country = KNOWN_COUNTRY_VALUES.has(rawCountry) ? rawCountry : '';

  const query = buildHistoryQuery({ tabKey, page, limit, search, country });

  const [rentalsRes, historyRes, servicesRes] = await Promise.all([
    backendFetch('/rentals'),
    backendFetch(`/rentals/history?${query.toString()}`),
    fetch(`${CORE_API_URL}/services`, { cache: 'no-store' }),
  ]);
  const rentals: Rental[] = rentalsRes.ok ? await rentalsRes.json() : [];
  const initialHistory = historyRes.ok ? await historyRes.json() : EMPTY_HISTORY;
  const services: ServiceOption[] = servicesRes.ok ? await servicesRes.json() : [];

  return (
    <div className="flex h-full flex-col">
      <div className="mb-6 flex shrink-0 items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Rentals</h1>
          <p className="mt-1 text-sm text-slate-500">Manage your active and previous virtual number rentals in real-time.</p>
        </div>
        <RentNumberButton services={services} />
      </div>

      <RentalsClient
        initialRentals={rentals}
        initialHistory={initialHistory}
        initialTabKey={tabKey}
        initialSearch={search}
        initialCountry={country}
      />
    </div>
  );
}
