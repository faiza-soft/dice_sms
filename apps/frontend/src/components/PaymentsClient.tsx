'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AddFundsModal } from './AddFundsModal';
import { TablePagination } from './TablePagination';
import { CopyIcon, PlusIcon, SearchIcon, WalletIcon, XIcon } from './icons';
import { formatPrice } from '@/lib/format';
import type { Transaction } from '@/lib/dashboardFormat';
import { useWalletPolling, useWalletStore } from '@/stores/walletStore';

interface PaginatedTransactions {
  items: Transaction[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

const EMPTY_HISTORY: PaginatedTransactions = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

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

  function refetch(overrides: { page?: number; limit?: number; search?: string } = {}) {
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
        if (data) setHistory(data);
      })
      .finally(() => setLoading(false));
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
      <div className="mb-6 flex shrink-0 items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payments</h1>
          <p className="mt-1 text-sm text-slate-500">View your deposit history and payment references.</p>
        </div>
        <button
          onClick={() => setAddFundsOpen(true)}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          <PlusIcon width={16} height={16} /> Deposit Funds
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Payment Records ({safeHistory.total})</h2>
          <form onSubmit={handleSearchSubmit} className="relative w-64">
            <SearchIcon width={14} height={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by transaction ID..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-7 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <XIcon width={13} height={13} />
              </button>
            )}
          </form>
        </div>

        <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-auto">
          {loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
            </div>
          )}
          <table className="w-full min-w-[960px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium">Payment Method</th>
                <th className="pb-2 font-medium">Amount</th>
                <th className="pb-2 font-medium">Transaction ID</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium">Fee</th>
                <th className="pb-2 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {safeHistory.items.map((tx) => {
                const txId = transactionIdOf(tx);
                return (
                  <tr key={tx.id} className="border-t border-slate-100">
                    <td className="whitespace-nowrap py-3 text-slate-500">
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
                      <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                        <WalletIcon width={14} height={14} className="text-indigo-500" />
                        {paymentMethodLabel(tx)}
                      </span>
                    </td>
                    <td className="py-3 font-semibold text-emerald-600">+{formatPrice(tx.amountCents)}</td>
                    <td className="py-3">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-500">
                        {txId.length > 16 ? `${txId.slice(0, 16)}…` : txId}
                        <button onClick={() => handleCopy(txId)} title="Copy" className="text-slate-400 hover:text-slate-700">
                          <CopyIcon width={12} height={12} />
                        </button>
                        {copiedId === txId && <span className="text-[10px] text-emerald-600">Copied</span>}
                      </span>
                    </td>
                    <td className="py-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Completed
                      </span>
                    </td>
                    <td className="py-3 text-slate-500">$0.00 (0%)</td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => handleCopy(txId)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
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
            <p className="py-8 text-center text-sm text-slate-400">No deposits yet.</p>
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
