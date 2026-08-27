'use client';

import { useEffect, useMemo, useState } from 'react';
import { SearchIcon } from './icons';
import { TablePagination } from './TablePagination';
import { formatPrice } from '@/lib/format';
import type { WalletData } from '@/lib/dashboardFormat';
import { useWalletPolling, useWalletStore } from '@/stores/walletStore';

const PAGE_SIZE = 10;

export function WalletClient({ initialWallet }: { initialWallet: WalletData | null }) {
  const balanceCents = useWalletStore((s) => s.balanceCents);
  const transactions = useWalletStore((s) => s.transactions);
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
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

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
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter((tx) => tx.type.toLowerCase().includes(q));
  }, [transactions, search]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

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
          <div className="relative w-56">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" width={14} height={14} />
            <input
              type="text"
              placeholder="Search by type..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
        </div>

        <div className="max-h-[60vh] overflow-y-auto">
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
              {pageItems.map((tx) => (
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
          {pageItems.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No transactions found.</p>}
        </div>

        <div className="mt-3">
          <TablePagination page={safePage} pageCount={pageCount} totalItems={filtered.length} onPageChange={setPage} />
        </div>
      </div>
    </div>
  );
}
