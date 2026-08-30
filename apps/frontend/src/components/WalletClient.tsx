'use client';

import { useEffect, useState } from 'react';
import { AddFundsModal } from './AddFundsModal';
import { StatCard } from './StatCard';
import { TablePagination } from './TablePagination';
import { ArrowDownCircleIcon, ArrowUpCircleIcon, PlusIcon, SearchIcon, WalletIcon, XIcon } from './icons';
import { formatPrice } from '@/lib/format';
import { TX_LABELS, type Transaction, type TransactionCounts, type WalletData } from '@/lib/dashboardFormat';
import { useWalletPolling, useWalletStore } from '@/stores/walletStore';
import { COUNTRY_OPTIONS } from '@/lib/phoneCountry';

interface PaginatedTransactions {
  items: Transaction[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

const TABS = [
  { key: 'all', label: 'All Transactions' },
  { key: 'deposits', label: 'Deposits' },
  { key: 'rentals', label: 'Rentals' },
  { key: 'refunds', label: 'Refunds' },
  { key: 'referrals', label: 'Referrals' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

const EMPTY_COUNTS: TransactionCounts = { all: 0, deposits: 0, rentals: 0, refunds: 0, referrals: 0 };

/** Every transaction type carries different meta — build a human description from whichever field it has. */
function describeTransaction(tx: Transaction): string {
  const label = TX_LABELS[tx.type] ?? tx.type;
  if (tx.meta?.service) return `${label} (${tx.meta.service})`;
  if (tx.meta?.toEmail) return `${label} — to ${tx.meta.toEmail}`;
  if (tx.meta?.fromEmail) return `${label} — from ${tx.meta.fromEmail}`;
  return label;
}

/** Short, still-real reference derived from the transaction's own id — not a separate fabricated code. */
function referenceOf(tx: Transaction): string {
  return `#${tx.id.replace(/-/g, '').slice(-8).toUpperCase()}`;
}

export function WalletClient({
  initialWallet,
  initialHistory,
}: {
  initialWallet: WalletData | null;
  initialHistory: PaginatedTransactions;
}) {
  const balanceCents = useWalletStore((s) => s.balanceCents);
  useWalletPolling();

  const [totalDepositedCents, setTotalDepositedCents] = useState(initialWallet?.totalDepositedCents ?? 0);
  const [totalSpentCents, setTotalSpentCents] = useState(initialWallet?.totalSpentCents ?? 0);
  const [counts, setCounts] = useState<TransactionCounts>(initialWallet?.transactionCounts ?? EMPTY_COUNTS);

  useEffect(() => {
    if (initialWallet) useWalletStore.getState().hydrate(initialWallet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Re-pulls balance + the aggregate stat-card/tab-count numbers — called after a deposit completes or a transfer is sent. */
  async function refreshSummary() {
    const res = await fetch('/api/wallet', { cache: 'no-store' });
    if (!res.ok) return;
    const data: WalletData = await res.json();
    useWalletStore.getState().hydrate(data);
    setTotalDepositedCents(data.totalDepositedCents);
    setTotalSpentCents(data.totalSpentCents);
    setCounts(data.transactionCounts);
  }

  const [addFundsOpen, setAddFundsOpen] = useState(false);

  const [tab, setTab] = useState<TabKey>('all');
  const [history, setHistory] = useState<PaginatedTransactions>(initialHistory);
  const [page, setPage] = useState(initialHistory.page);
  const [limit, setLimit] = useState(initialHistory.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);

  async function fetchHistory() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    if (tab !== 'all') params.set('tab', tab);
    if (country) params.set('country', country);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/wallet/transactions?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) setHistory(await res.json());
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    fetchHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, search, tab, country]);

  function handleTabChange(key: TabKey) {
    setTab(key);
    setPage(1);
  }

  function handleCountryChange(value: string) {
    setCountry(value);
    setPage(1);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  }

  function handleClearSearch() {
    setSearchInput('');
    setSearch('');
    setPage(1);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="mb-5 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Wallet</h1>
          <p className="mt-0.5 text-sm text-slate-500">Manage your balance, deposits, and full transaction history.</p>
        </div>
        <button
          onClick={() => setAddFundsOpen(true)}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          <PlusIcon width={16} height={16} /> Add Funds
        </button>
      </div>

      <div className="mb-6 grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Available Balance"
          value={balanceCents !== null ? formatPrice(balanceCents) : '—'}
          subtext="Ready for immediate rentals"
          subtextTone="positive"
          icon={<WalletIcon />}
        />
        <StatCard
          label="Total Deposited"
          value={formatPrice(totalDepositedCents)}
          subtext="All-time incoming funding"
          icon={<ArrowDownCircleIcon />}
        />
        <StatCard
          label="Total Spent"
          value={formatPrice(totalSpentCents)}
          subtext="Across verified rentals"
          icon={<ArrowUpCircleIcon />}
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-5">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => handleTabChange(t.key)}
                className={`flex items-center gap-1.5 border-b-2 pb-2.5 text-sm font-medium transition-colors ${
                  tab === t.key ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.label}
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                    tab === t.key ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {counts[t.key]}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <form onSubmit={handleSearchSubmit} className="relative w-56">
              <SearchIcon width={14} height={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search by service..."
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
            <select
              value={country}
              onChange={(e) => handleCountryChange(e.target.value)}
              title="Only Rental Charge transactions carry a country — other transaction types won't match a country filter."
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            >
              <option value="">All Countries</option>
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.flag} {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-auto">
          {historyLoading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
            </div>
          )}
          <table className="w-full min-w-[840px] text-sm">
            <thead className="sticky top-0 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="pb-2 font-medium">Date</th>
                <th className="pb-2 font-medium">Type</th>
                <th className="pb-2 font-medium">Description</th>
                <th className="pb-2 font-medium">Reference</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {history.items.map((tx) => (
                <tr key={tx.id} className="border-t border-slate-100">
                  <td className="whitespace-nowrap py-2.5 text-slate-500">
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
                  <td className="py-2.5">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {TX_LABELS[tx.type] ?? tx.type}
                    </span>
                  </td>
                  <td className="py-2.5 font-medium text-slate-900">{describeTransaction(tx)}</td>
                  <td className="py-2.5 font-mono text-xs text-slate-400">{referenceOf(tx)}</td>
                  <td className="py-2.5">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Completed
                    </span>
                  </td>
                  <td
                    className={`py-2.5 text-right font-semibold tabular-nums ${
                      tx.amountCents >= 0 ? 'text-emerald-600' : 'text-slate-900'
                    }`}
                  >
                    {tx.amountCents >= 0 ? '+' : ''}
                    {formatPrice(tx.amountCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {history.items.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No transactions found.</p>}
        </div>

        <div className="mt-3 shrink-0">
          <TablePagination
            page={history.page}
            pageCount={history.pageCount}
            totalItems={history.total}
            onPageChange={setPage}
            pageSize={limit}
            onPageSizeChange={(size) => {
              setLimit(size);
              setPage(1);
            }}
          />
        </div>
      </div>

      {addFundsOpen && (
        <AddFundsModal
          onClose={() => setAddFundsOpen(false)}
          onDeposited={refreshSummary}
          onTransferred={() => {
            refreshSummary();
            fetchHistory();
          }}
        />
      )}
    </div>
  );
}
