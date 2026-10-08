'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AddFundsModal } from './AddFundsModal';
import { TablePagination } from './TablePagination';
import { DashboardPageHeader } from './DashboardPageHeader';
import { SearchInput } from './SearchInput';
import { LoadingOverlay } from './LoadingOverlay';
import { CopyIcon, PlusIcon, WalletIcon } from './icons';
import { formatPrice } from '@/lib/format';
import type { Transaction } from '@/lib/dashboardFormat';
import { useWalletPolling, useWalletStore } from '@/stores/walletStore';
import type { Paginated } from '@/lib/pagination';

type PaginatedTransactions = Paginated<Transaction>;

const EMPTY_HISTORY: PaginatedTransactions = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

/** Real labels for the only two gateways actually wired up — see AddFundsModal's PAYMENT_METHODS. */
const METHOD_LABELS: Record<string, string> = {
  usdttrc20: 'Tether USDT (TRC-20)',
  btc: 'Bitcoin (BTC)',
};

/** Older deposits recorded before payCurrency capture (or a currency we don't recognize) show a plain dash rather than a guess. */
function paymentMethodLabel(tx: Transaction): string {
  const currency = tx.meta?.payCurrency;
  return (currency && METHOD_LABELS[currency]) || '—';
}

/** Falls back to the same short, derived-from-id reference the Wallet page uses when a deposit predates gatewayPaymentId capture. */
function transactionIdOf(tx: Transaction): string {
  return tx.meta?.gatewayPaymentId ?? `#${tx.id.replace(/-/g, '').slice(-8).toUpperCase()}`;
}

export function PaymentsClient({
  initialHistory,
  initialSearch,
}: {
  initialHistory: PaginatedTransactions;
  initialSearch: string;
}) {
  useWalletPolling();
  useEffect(() => {
    useWalletStore.getState().refresh();
  }, []);

  const router = useRouter();
  const pathname = usePathname();

  const [history, setHistory] = useState<PaginatedTransactions>(initialHistory);
  const [page, setPage] = useState(initialHistory.page);
  const [limit, setLimit] = useState(initialHistory.limit);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [loading, setLoading] = useState(false);
  const [addFundsOpen, setAddFundsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  function syncUrl(next: { page?: number; limit?: number; search?: string }) {
    const merged = { page: next.page ?? page, limit: next.limit ?? limit, search: next.search ?? search };
    const params = new URLSearchParams();
    if (merged.page !== 1) params.set('page', String(merged.page));
    if (merged.limit !== 10) params.set('limit', String(merged.limit));
    if (merged.search) params.set('search', merged.search);
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  // Bumped on every refetch call; a response only gets applied if it's
  // still the most recent one requested — without this, rapid pagination/
  // filter changes could let an earlier, slower response land after a
  // later, faster one and silently overwrite the newer table data.
  const requestIdRef = useRef(0);

  function refetch(overrides: { page?: number; limit?: number; search?: string } = {}) {
    const requestId = ++requestIdRef.current;
    const params = new URLSearchParams({
      page: String(overrides.page ?? page),
      limit: String(overrides.limit ?? limit),
      tab: 'deposits',
    });
    const s = overrides.search ?? search;
    if (s) params.set('search', s);
    setLoading(true);
    return fetch(`/api/wallet/transactions?${params.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaginatedTransactions | null) => {
        if (data && requestIdRef.current === requestId) setHistory(data);
      })
      .catch(() => {
        // transient network error — keep whatever was last on screen
      })
      .finally(() => {
        if (requestIdRef.current === requestId) setLoading(false);
      });
  }

  const isFirstRun = useRef(true);
  useEffect(() => {
    if (isFirstRun.current) {
      isFirstRun.current = false;
      return;
    }
    refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, search]);

  function handlePageChange(nextPage: number) {
    setPage(nextPage);
    syncUrl({ page: nextPage });
  }

  function handlePageSizeChange(size: number) {
    setLimit(size);
    setPage(1);
    syncUrl({ limit: size, page: 1 });
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
    syncUrl({ search: searchInput, page: 1 });
  }

  function handleClearSearch() {
    setSearchInput('');
    setSearch('');
    setPage(1);
    syncUrl({ search: '', page: 1 });
  }

  function handleCopy(id: string) {
    navigator.clipboard?.writeText(id).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((v) => (v === id ? null : v)), 1500);
    });
  }

  const safeHistory = history ?? EMPTY_HISTORY;

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader
        title="Payments"
        subtitle="View your deposit history and payment references."
        action={
          <button
            onClick={() => setAddFundsOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <PlusIcon width={16} height={16} /> Deposit Funds
          </button>
        }
      />

      <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Payment Records ({safeHistory.total})</h2>
          <SearchInput
            value={searchInput}
            onChange={setSearchInput}
            onSubmit={handleSearchSubmit}
            onClear={handleClearSearch}
            placeholder="Search by transaction ID..."
          />
        </div>

        <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
        <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[960px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium">Payment Method</th>
                <th className="pb-2 font-medium">Amount</th>
                <th className="pb-2 font-medium">Transaction ID</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {safeHistory.items.map((tx) => {
                const txId = transactionIdOf(tx);
                return (
                  <tr key={tx.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="whitespace-nowrap py-3 text-slate-500 dark:text-slate-400">
                      {/* suppressHydrationWarning: renders in the viewer's own timezone, which
                          the server can't know ahead of time — corrects itself instantly on mount. */}
                      <span suppressHydrationWarning>
                        {new Date(tx.createdAt).toLocaleString(undefined, {
                          year: 'numeric',
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </td>
                    <td className="py-3">
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-900 dark:text-slate-100">
                        <WalletIcon width={14} height={14} className="text-indigo-500" />
                        {paymentMethodLabel(tx)}
                      </span>
                    </td>
                    <td className="py-3 font-semibold text-emerald-600 dark:text-emerald-400">+{formatPrice(tx.amountCents)}</td>
                    <td className="py-3">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {txId.length > 16 ? `${txId.slice(0, 16)}…` : txId}
                        <button onClick={() => handleCopy(txId)} title="Copy" className="text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-300">
                          <CopyIcon width={12} height={12} />
                        </button>
                        {copiedId === txId && <span className="text-[10px] text-emerald-600 dark:text-emerald-400">Copied</span>}
                      </span>
                    </td>
                    <td className="py-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Completed
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => handleCopy(txId)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        Copy ID
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {safeHistory.items.length === 0 && !loading && (
            <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No deposits yet.</p>
          )}
        </div>

        <div className="mt-3 shrink-0">
          <TablePagination
            page={safeHistory.page}
            pageCount={safeHistory.pageCount}
            totalItems={safeHistory.total}
            onPageChange={handlePageChange}
            pageSize={limit}
            onPageSizeChange={handlePageSizeChange}
          />
        </div>
      </div>

      {addFundsOpen && (
        <AddFundsModal
          showTransferTab={false}
          onClose={() => setAddFundsOpen(false)}
          onDeposited={() => {
            useWalletStore.getState().refresh();
            refetch();
          }}
        />
      )}
    </div>
  );
}
