'use client';

import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { StatCard } from './StatCard';
import { TablePagination } from './TablePagination';
import { ArrowDownCircleIcon, ArrowUpCircleIcon, PlusIcon, SearchIcon, WalletIcon, XIcon } from './icons';
import { formatPrice } from '@/lib/format';
import { TX_LABELS, type Transaction, type TransactionCounts, type WalletData } from '@/lib/dashboardFormat';
import { useWalletPolling, useWalletStore } from '@/stores/walletStore';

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
  const [modalTab, setModalTab] = useState<'deposit' | 'transfer'>('deposit');
  const [depositAmount, setDepositAmount] = useState('10');
  const [payAddress, setPayAddress] = useState<string | null>(null);
  const [toEmail, setToEmail] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const [tab, setTab] = useState<TabKey>('all');
  const [history, setHistory] = useState<PaginatedTransactions>(initialHistory);
  const [page, setPage] = useState(initialHistory.page);
  const [limit, setLimit] = useState(initialHistory.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);

  async function fetchHistory() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    if (tab !== 'all') params.set('tab', tab);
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
  }, [page, limit, search, tab]);

  function handleTabChange(key: TabKey) {
    setTab(key);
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

  function openAddFunds() {
    setModalTab('deposit');
    setMessage(null);
    setPayAddress(null);
    setAddFundsOpen(true);
  }

  async function handleDeposit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    setPayAddress(null);
    const res = await fetch('/api/wallet/deposit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amountCents: Math.round(Number(depositAmount) * 100) }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.message ?? 'Could not start a deposit right now.');
      return;
    }
    setPayAddress(`Send ${data.payAmount} ${data.payCurrency} to: ${data.payAddress}`);
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch('/api/wallet/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toEmail, amountCents: Math.round(Number(transferAmount) * 100) }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.message ?? 'Transfer failed.');
      return;
    }
    setMessage('Transfer sent.');
    setToEmail('');
    setTransferAmount('');
    refreshSummary();
    fetchHistory();
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Wallet</h1>
          <p className="mt-0.5 text-sm text-slate-500">Manage your balance, deposits, and full transaction history.</p>
        </div>
        <button
          onClick={openAddFunds}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          <PlusIcon width={16} height={16} /> Add Funds
        </button>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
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

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 sm:border-0">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => handleTabChange(t.key)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  tab === t.key ? 'bg-indigo-50 text-indigo-600' : 'text-slate-500 hover:bg-slate-50'
                }`}
              >
                {t.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                    tab === t.key ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {counts[t.key]}
                </span>
              </button>
            ))}
          </div>

          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative w-56">
              <input
                type="text"
                placeholder="Search by service..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-8 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <XIcon width={14} height={14} />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <SearchIcon width={14} height={14} /> Search
            </button>
          </form>
        </div>

        <div className="relative max-h-[60vh] overflow-y-auto">
          {historyLoading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
            </div>
          )}
          <table className="w-full text-sm">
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
                    {new Date(tx.createdAt).toLocaleString(undefined, {
                      year: 'numeric',
                      month: '2-digit',
                      day: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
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

        <div className="mt-3">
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
        <Modal title="Add Funds" onClose={() => setAddFundsOpen(false)}>
          <div className="mb-4 flex gap-4 border-b border-slate-200 text-sm">
            <button
              onClick={() => setModalTab('deposit')}
              className={
                modalTab === 'deposit'
                  ? 'border-b-2 border-indigo-600 pb-2 font-medium text-slate-900'
                  : 'pb-2 text-slate-500'
              }
            >
              Deposit money
            </button>
            <button
              onClick={() => setModalTab('transfer')}
              className={
                modalTab === 'transfer'
                  ? 'border-b-2 border-indigo-600 pb-2 font-medium text-slate-900'
                  : 'pb-2 text-slate-500'
              }
            >
              Transfer
            </button>
          </div>

          {modalTab === 'deposit' && (
            <form onSubmit={handleDeposit} className="space-y-3">
              <label className="block text-sm text-slate-600">Amount (USD)</label>
              <input
                type="number"
                min={1}
                step="0.01"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
              />
              <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500">
                Deposit via crypto
              </button>
              {payAddress && <p className="break-all text-sm text-slate-600">{payAddress}</p>}
            </form>
          )}

          {modalTab === 'transfer' && (
            <form onSubmit={handleTransfer} className="space-y-3">
              <label className="block text-sm text-slate-600">Recipient email</label>
              <input
                type="email"
                required
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
              />
              <label className="block text-sm text-slate-600">Amount (USD)</label>
              <input
                type="number"
                min={0.01}
                step="0.01"
                required
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
              />
              <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500">
                Transfer money
              </button>
            </form>
          )}

          {message && <p className="mt-3 text-sm text-slate-600">{message}</p>}
        </Modal>
      )}
    </div>
  );
}
