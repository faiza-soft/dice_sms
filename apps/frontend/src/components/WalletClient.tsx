'use client';

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AddFundsModal } from './AddFundsModal';
import { ManualDepositHistoryModal } from './ManualDepositHistoryModal';
import { StatCard } from './StatCard';
import { TablePagination } from './TablePagination';
import { DashboardPageHeader } from './DashboardPageHeader';
import { SearchInput } from './SearchInput';
import { LoadingOverlay } from './LoadingOverlay';
import { TabBar } from './TabBar';
import { CountrySelect } from './CountrySelect';
import { ArrowDownCircleIcon, ArrowUpCircleIcon, CopyIcon, HistoryIcon, PlusIcon, WalletIcon } from './icons';
import { formatPrice } from '@/lib/format';
import { TX_LABELS, type Transaction, type TransactionCounts, type WalletData } from '@/lib/dashboardFormat';
import { useWalletPolling, useWalletStore } from '@/stores/walletStore';
import type { Paginated } from '@/lib/pagination';

type PaginatedTransactions = Paginated<Transaction>;

const TABS = [
  { key: 'all', label: 'All Transactions' },
  { key: 'deposits', label: 'Deposits' },
  { key: 'rentals', label: 'Rentals' },
  { key: 'refunds', label: 'Refunds' },
  { key: 'referrals', label: 'Referrals' },
] as const;

type TabKey = (typeof TABS)[number]['key'];

const EMPTY_COUNTS: TransactionCounts = { all: 0, deposits: 0, rentals: 0, refunds: 0, referrals: 0 };

/** Known gateway currency codes formatted for display — falls back to the raw code (uppercased) for anything new. */
const PAY_CURRENCY_LABELS: Record<string, string> = {
  btc: 'BTC',
  eth: 'ETH',
  usdttrc20: 'USDT (TRC-20)',
  usdterc20: 'USDT (ERC-20)',
  usdtbep20: 'USDT (BEP-20)',
  ltc: 'LTC',
  doge: 'DOGE',
};

function formatPayCurrency(code: string): string {
  return PAY_CURRENCY_LABELS[code.toLowerCase()] ?? code.toUpperCase();
}

/** Every transaction type carries different meta — build a human description from whichever field it has. */
function describeTransaction(tx: Transaction): string {
  const label = TX_LABELS[tx.type] ?? tx.type;
  if (tx.type === 'DEPOSIT' && tx.meta?.payCurrency) return `${label} — ${formatPayCurrency(tx.meta.payCurrency)}`;
  if (tx.meta?.service) return `${label} (${tx.meta.service})`;
  if (tx.meta?.toEmail) return `${label} — to ${tx.meta.toEmail}`;
  if (tx.meta?.fromEmail) return `${label} — from ${tx.meta.fromEmail}`;
  return label;
}

/** The gateway's own payment id for deposits that have one, otherwise a short reference derived from the transaction's own id — never a fabricated code. */
function referenceOf(tx: Transaction): string {
  if (tx.type === 'DEPOSIT' && tx.meta?.gatewayPaymentId) return tx.meta.gatewayPaymentId;
  return `#${tx.id.replace(/-/g, '').slice(-8).toUpperCase()}`;
}

async function copyReference(value: string) {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    // Clipboard access can be denied by the browser — silently ignored, the value is still visible to select/copy manually.
  }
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

  // Landing here with both `?checkout=return` (set on the returnUrl this app
  // itself gave the gateway — see merchant-gateway.gateway.ts) and a real
  // window.opener means this tab is specifically the deposit popup
  // AddFundsModal opened, now back from the gateway's "Return to store"
  // link — that link is an explicit click, not an auto-redirect, since the
  // gateway's own checkout page had that removed as an open-redirect fix
  // (payment-gateway-api's InvoiceCheckout.tsx). window.opener is the part
  // that keeps this from also firing for an unrelated tab that happens to
  // load /wallet?checkout=return some other way (typed, bookmarked, shared)
  // — only a tab actually opened via window.open() ever has one.
  const searchParams = useSearchParams();
  const isReturningFromCheckout =
    searchParams.get('checkout') === 'return' && typeof window !== 'undefined' && !!window.opener;

  useEffect(() => {
    if (!isReturningFromCheckout) return;
    const timer = setTimeout(() => window.close(), 1200);
    return () => clearTimeout(timer);
  }, [isReturningFromCheckout]);

  /** Re-pulls balance + the aggregate stat-card/tab-count numbers — called after a deposit completes or a transfer is sent. */
  async function refreshSummary() {
    try {
      const res = await fetch('/api/wallet', { cache: 'no-store' });
      if (!res.ok) return;
      const data: WalletData = await res.json();
      useWalletStore.getState().hydrate(data);
      setTotalDepositedCents(data.totalDepositedCents);
      setTotalSpentCents(data.totalSpentCents);
      setCounts(data.transactionCounts);
    } catch {
      // transient network error — keep whatever was last on screen
    }
  }

  const [addFundsOpen, setAddFundsOpen] = useState(false);
  const [manualHistoryOpen, setManualHistoryOpen] = useState(false);

  const [tab, setTab] = useState<TabKey>('all');
  const [history, setHistory] = useState<PaginatedTransactions>(initialHistory);
  const [page, setPage] = useState(initialHistory.page);
  const [limit, setLimit] = useState(initialHistory.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  // Bumped on every fetchHistory call; a response only gets applied if it's
  // still the most recent one requested — without this, rapid pagination/
  // filter changes could let an earlier, slower response land after a
  // later, faster one and silently overwrite the newer table data.
  const requestIdRef = useRef(0);

  async function fetchHistory() {
    const requestId = ++requestIdRef.current;
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    if (tab !== 'all') params.set('tab', tab);
    if (country) params.set('country', country);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/wallet/transactions?${params.toString()}`, { cache: 'no-store' });
      if (requestIdRef.current !== requestId) return;
      if (res.ok) {
        const data = await res.json();
        if (requestIdRef.current !== requestId) return;
        setHistory(data);
      }
    } catch {
      // transient network error — keep whatever was last on screen
    } finally {
      if (requestIdRef.current === requestId) setHistoryLoading(false);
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
      {isReturningFromCheckout && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400">
          Payment complete — closing this tab… you can close it yourself if it stays open.
        </div>
      )}
      <DashboardPageHeader
        title="Wallet"
        subtitle="Manage your balance, deposits, and full transaction history."
        className="mb-5"
        action={
          <div className="flex items-center gap-2">
            <button
              onClick={() => setManualHistoryOpen(true)}
              title="My manual deposit requests"
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <HistoryIcon width={16} height={16} /> My Requests
            </button>
            <button
              onClick={() => setAddFundsOpen(true)}
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              <PlusIcon width={16} height={16} /> Add Funds
            </button>
          </div>
        }
      />

      <div className="mb-6 grid shrink-0 grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Available Balance"
          value={balanceCents !== null ? formatPrice(balanceCents) : '—'}
          subtext="Ready for immediate rentals"
          subtextTone="positive"
          icon={<WalletIcon />}
          accent="emerald"
        />
        <StatCard
          label="Total Deposited"
          value={formatPrice(totalDepositedCents)}
          subtext="All-time incoming funding"
          icon={<ArrowDownCircleIcon />}
          accent="sky"
        />
        <StatCard
          label="Total Spent"
          value={formatPrice(totalSpentCents)}
          subtext="Across verified rentals"
          icon={<ArrowUpCircleIcon />}
          accent="amber"
        />
      </div>

      <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 shrink-0">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">All Transaction History</h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">Every deposit, rental charge, refund, and referral payout on your account.</p>
        </div>

        <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
          <TabBar
            tabs={TABS.map((t) => ({ ...t, count: counts[t.key] }))}
            active={tab}
            onChange={(key) => handleTabChange(key as TabKey)}
          />

          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <SearchInput
              value={searchInput}
              onChange={setSearchInput}
              onSubmit={handleSearchSubmit}
              onClear={handleClearSearch}
              placeholder="Search by service..."
              className="w-56 min-w-0 flex-1"
            />
            <div className="shrink-0">
              <CountrySelect
                value={country}
                onChange={handleCountryChange}
                title="Only Rental Charge transactions carry a country — other transaction types won't match a country filter."
              />
            </div>
          </div>
        </div>

        <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
        <div className="relative min-h-0 flex-1 overflow-y-auto overflow-x-auto">
          {historyLoading && <LoadingOverlay />}
          <table className="w-full min-w-[840px] text-sm">
            <thead className="sticky top-0 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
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
                <tr key={tx.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="whitespace-nowrap py-2.5 text-slate-500 dark:text-slate-400">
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
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {TX_LABELS[tx.type] ?? tx.type}
                    </span>
                  </td>
                  <td className="py-2.5 font-medium text-slate-900 dark:text-slate-100">{describeTransaction(tx)}</td>
                  <td className="py-2.5">
                    <button
                      type="button"
                      onClick={() => copyReference(referenceOf(tx))}
                      title="Copy reference"
                      className="group flex items-center gap-1.5 font-mono text-xs text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
                    >
                      {referenceOf(tx)}
                      <CopyIcon width={12} height={12} className="shrink-0 opacity-0 group-hover:opacity-100" />
                    </button>
                  </td>
                  <td className="py-2.5">
                    <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Completed
                    </span>
                  </td>
                  <td
                    className={`py-2.5 text-right font-semibold tabular-nums ${
                      tx.amountCents >= 0 ? 'text-emerald-600' : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {tx.amountCents >= 0 ? '+' : ''}
                    {formatPrice(tx.amountCents)}
                    <span className="ml-1 text-xs font-normal text-slate-400 dark:text-slate-500">USD</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {history.items.length === 0 && <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No transactions found.</p>}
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
        />
      )}

      {manualHistoryOpen && <ManualDepositHistoryModal onClose={() => setManualHistoryOpen(false)} />}
    </div>
  );
}
