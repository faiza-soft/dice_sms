import { backendFetch } from '@/lib/serverApi';
import { PaymentsClient } from '@/components/PaymentsClient';
import type { Transaction } from '@/lib/dashboardFormat';

interface PaginatedTransactions {
  items: Transaction[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

const EMPTY_HISTORY: PaginatedTransactions = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

/**
 * Deposit-only view of the wallet ledger (docs: the mockup's separate
 * "Payments" nav item previously just linked back to /wallet) — reuses the
 * exact same /wallet/transactions endpoint Wallet's own "Deposits" tab
 * already calls, just as its own dedicated page.
 */
export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const limit = [10, 25, 50].includes(Number(sp.limit)) ? Number(sp.limit) : 10;
  const search = typeof sp.search === 'string' ? sp.search : '';

  const params = new URLSearchParams({ page: String(page), limit: String(limit), tab: 'deposits' });
  if (search) params.set('search', search);

  const res = await backendFetch(`/wallet/transactions?${params.toString()}`);
  const initialHistory: PaginatedTransactions = res.ok ? await res.json() : EMPTY_HISTORY;

  return <PaymentsClient initialHistory={initialHistory} initialSearch={search} />;
}
