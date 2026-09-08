import { backendFetch } from '@/lib/serverApi';
import { ServicesClient, type BrowseService } from '@/components/ServicesClient';
import { DEFAULT_PAGE_SIZE, DEFAULT_TAB_KEY, PAGE_SIZE_OPTIONS, TERM_TABS } from '@/lib/rentalTabs';

interface PaginatedServices {
  items: BrowseService[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

const EMPTY_HISTORY: PaginatedServices = { items: [], total: 0, page: 1, limit: DEFAULT_PAGE_SIZE, pageCount: 1 };

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const rawTab = typeof sp.tab === 'string' ? sp.tab : undefined;
  const tabKey = TERM_TABS.some((t) => t.key === rawTab) ? rawTab! : DEFAULT_TAB_KEY;
  const page = Math.max(1, Number(sp.page) || 1);
  const limit = PAGE_SIZE_OPTIONS.includes(Number(sp.limit)) ? Number(sp.limit) : DEFAULT_PAGE_SIZE;
  // Deep-links from the TopBar search dropdown (`/services?q=whatsapp`) use
  // `q`; the page's own search box syncs to `search` — both land here.
  const search = typeof sp.search === 'string' ? sp.search : typeof sp.q === 'string' ? sp.q : '';

  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search) params.set('search', search);
  params.set('type', TERM_TABS.find((t) => t.key === tabKey)!.isLtr ? 'long' : 'short');

  const res = await backendFetch(`/services/browse?${params.toString()}`);
  const initialHistory: PaginatedServices = res.ok ? await res.json() : EMPTY_HISTORY;

  return (
    <div className="flex h-full flex-col">
      <div className="mb-6 shrink-0">
        <h1 className="text-2xl font-bold text-slate-900">Services</h1>
        <p className="mt-1 text-sm text-slate-500">Browse supported online platforms and instant SMS verification availability.</p>
      </div>

      <ServicesClient initialHistory={initialHistory} initialTabKey={tabKey} initialSearch={search} />
    </div>
  );
}
