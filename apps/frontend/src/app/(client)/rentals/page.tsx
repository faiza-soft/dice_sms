import { backendFetch } from '@/lib/serverApi';
import { RentalsClient } from '@/components/RentalsClient';
import { RentNumberButton } from '@/components/dashboard/RentNumberButton';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import type { Rental, ServiceOption } from '@/lib/dashboardFormat';
import { DEFAULT_PAGE_SIZE, DEFAULT_TAB_KEY, PAGE_SIZES, TERM_TABS, buildHistoryQuery } from '@/lib/rentalTabs';
import { COUNTRY_OPTIONS } from '@/lib/phoneCountry';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';
const EMPTY_HISTORY = { items: [], total: 0, page: 1, limit: DEFAULT_PAGE_SIZE, pageCount: 1 };
const KNOWN_COUNTRY_VALUES = new Set(COUNTRY_OPTIONS.map((c) => c.value));

export default async function RentalsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawTab = typeof sp.tab === 'string' ? sp.tab : undefined;
  const tabKey = TERM_TABS.some((t) => t.key === rawTab) ? rawTab! : DEFAULT_TAB_KEY;
  const page = Math.max(1, Number(sp.page) || 1);
  const rawLimit = Number(sp.limit);
  const limit = (PAGE_SIZES as readonly number[]).includes(rawLimit) ? rawLimit : DEFAULT_PAGE_SIZE;
  const search = typeof sp.search === 'string' ? sp.search : '';
  const rawCountry = typeof sp.country === 'string' ? sp.country : '';
  const country = KNOWN_COUNTRY_VALUES.has(rawCountry) ? rawCountry : '';

  const query = buildHistoryQuery({ tabKey, page, limit, search, country });

  const [rentalsRes, historyRes, servicesRes] = await Promise.all([
    backendFetch('/rentals').catch(() => null),
    backendFetch(`/rentals/history?${query.toString()}`).catch(() => null),
    fetch(`${CORE_API_URL}/services`, { cache: 'no-store' }).catch(() => null),
  ]);
  const rentals: Rental[] = rentalsRes?.ok ? await rentalsRes.json() : [];
  const initialHistory = historyRes?.ok ? await historyRes.json() : EMPTY_HISTORY;
  const services: ServiceOption[] = servicesRes?.ok ? await servicesRes.json() : [];

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader
        title="Rentals"
        subtitle="Manage your active and previous virtual number rentals in real-time."
        action={<RentNumberButton services={services} />}
      />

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
