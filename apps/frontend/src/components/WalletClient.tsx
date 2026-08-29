'use client';

import { useEffect, useState } from 'react';
import { SearchIcon, XIcon } from './icons';
import { TablePagination } from './TablePagination';
import { formatPrice } from '@/lib/format';
import type { Transaction, WalletData } from '@/lib/dashboardFormat';
import { useWalletPolling, useWalletStore } from '@/stores/walletStore';

interface PaginatedTransactions {
  items: Transaction[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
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

  useEffect(() => {
    if (initialWallet) useWalletStore.getState().hydrate(initialWallet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [tab, setTab] = useState<'deposit' | 'transfer'>('deposit');
  const [depositAmount, setDepositAmount] = useState('10');
  const [payAddress, setPayAddress] = useState<string | null>(null);
  const [toEmail, setToEmail] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  const [history, setHistory] = useState<PaginatedTransactions>(initialHistory);
  const [page, setPage] = useState(initialHistory.page);
  const [limit, setLimit] = useState(initialHistory.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);

  async function fetchHistory() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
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
  }, [page, limit, search]);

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
    useWalletStore.getState().refresh();
    fetchHistory();
  }

  return (
    <div>
      <div className="inline-block rounded-2xl border border-emerald-200 bg-emerald-50 px-6 py-4 mb-6">
        <p className="text-2xl font-bold text-emerald-600">
          {balanceCents !== null ? formatPrice(balanceCents) : '—'}
        </p>
        <p className="text-xs text-slate-500">Current balance</p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm mb-6">
        <div className="flex gap-4 border-b border-slate-200 mb-4 text-sm">
          <button
            onClick={() => setTab('deposit')}
            className={tab === 'deposit' ? 'border-b-2 border-indigo-600 pb-2 font-medium text-slate-900' : 'text-slate-500 pb-2'}
          >
            Deposit money
          </button>
          <button
            onClick={() => setTab('transfer')}
            className={tab === 'transfer' ? 'border-b-2 border-indigo-600 pb-2 font-medium text-slate-900' : 'text-slate-500 pb-2'}
          >
            Transfer
          </button>
        </div>

        {tab === 'deposit' && (
          <form onSubmit={handleDeposit} className="space-y-3 max-w-sm">
            <label className="block text-sm text-slate-600">Amount (USD)</label>
            <input
              type="number"
              min={1}
              step="0.01"
              value={depositAmount}
              onChange={(e) => setDepositAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <button type="submit" className="rounded-lg bg-indigo-600 text-white px-4 py-2 font-medium hover:bg-indigo-500">
              Deposit via crypto
            </button>
            {payAddress && <p className="text-sm text-slate-600 break-all">{payAddress}</p>}
          </form>
        )}

        {tab === 'transfer' && (
          <form onSubmit={handleTransfer} className="space-y-3 max-w-sm">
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
            <button type="submit" className="rounded-lg bg-indigo-600 text-white px-4 py-2 font-medium hover:bg-indigo-500">
              Transfer money
            </button>
          </form>
        )}

        {message && <p className="mt-3 text-sm text-slate-600">{message}</p>}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Payment History</h2>
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <div className="relative w-56">
              <input
                type="text"
                placeholder="Search by type..."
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
                <th className="pb-2 font-medium">Type</th>
                <th className="pb-2 font-medium">Amount</th>
                <th className="pb-2 font-medium">Balance</th>
                <th className="pb-2 font-medium">Date</th>
              </tr>
            </thead>
            <tbody>
              {history.items.map((tx) => (
                <tr key={tx.id} className="border-t border-slate-100">
                  <td className="py-2 text-slate-900">{tx.type}</td>
                  <td className={`py-2 font-medium ${tx.amountCents >= 0 ? 'text-emerald-600' : 'text-slate-900'}`}>
                    {formatPrice(tx.amountCents)}
                  </td>
                  <td className="py-2 text-slate-600">{formatPrice(tx.balanceAfterCents)}</td>
                  <td className="py-2 text-slate-500">{new Date(tx.createdAt).toLocaleString()}</td>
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
    </div>
  );
}
