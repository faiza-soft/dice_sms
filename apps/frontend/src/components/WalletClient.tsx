'use client';

import { useEffect, useState } from 'react';

interface Transaction {
  id: string;
  type: string;
  amountCents: number;
  balanceAfterCents: number;
  createdAt: string;
}

interface WalletData {
  balanceCents: number;
  transactions: Transaction[];
}

function formatPrice(cents: number) {
  const sign = cents < 0 ? '-' : '';
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

export function WalletClient() {
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [tab, setTab] = useState<'deposit' | 'transfer'>('deposit');
  const [depositAmount, setDepositAmount] = useState('10');
  const [payAddress, setPayAddress] = useState<string | null>(null);
  const [toEmail, setToEmail] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  async function refresh() {
    const res = await fetch('/api/wallet', { cache: 'no-store' });
    if (res.ok) setWallet(await res.json());
  }

  useEffect(() => {
    refresh();
  }, []);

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
    refresh();
  }

  return (
    <div>
      <div className="inline-block rounded-lg bg-green-500/10 border border-green-500/30 px-6 py-4 mb-6">
        <p className="text-2xl font-bold text-green-300">
          {wallet ? formatPrice(wallet.balanceCents) : '—'}
        </p>
        <p className="text-xs text-white/50">Current balance</p>
      </div>

      <div className="flex gap-4 border-b border-white/10 mb-4 text-sm">
        <button
          onClick={() => setTab('deposit')}
          className={tab === 'deposit' ? 'border-b-2 border-white pb-2' : 'text-white/50 pb-2'}
        >
          Deposit money
        </button>
        <button
          onClick={() => setTab('transfer')}
          className={tab === 'transfer' ? 'border-b-2 border-white pb-2' : 'text-white/50 pb-2'}
        >
          Transfer
        </button>
      </div>

      {tab === 'deposit' && (
        <form onSubmit={handleDeposit} className="space-y-3 max-w-sm">
          <label className="block text-sm">Amount (USD)</label>
          <input
            type="number"
            min={1}
            step="0.01"
            value={depositAmount}
            onChange={(e) => setDepositAmount(e.target.value)}
            className="w-full rounded border border-white/20 bg-transparent px-3 py-2"
          />
          <button type="submit" className="rounded bg-white text-black px-4 py-2 font-medium">
            Deposit via crypto
          </button>
          {payAddress && <p className="text-sm text-white/70 break-all">{payAddress}</p>}
        </form>
      )}

      {tab === 'transfer' && (
        <form onSubmit={handleTransfer} className="space-y-3 max-w-sm">
          <label className="block text-sm">Recipient email</label>
          <input
            type="email"
            required
            value={toEmail}
            onChange={(e) => setToEmail(e.target.value)}
            className="w-full rounded border border-white/20 bg-transparent px-3 py-2"
          />
          <label className="block text-sm">Amount (USD)</label>
          <input
            type="number"
            min={0.01}
            step="0.01"
            required
            value={transferAmount}
            onChange={(e) => setTransferAmount(e.target.value)}
            className="w-full rounded border border-white/20 bg-transparent px-3 py-2"
          />
          <button type="submit" className="rounded bg-white text-black px-4 py-2 font-medium">
            Transfer money
          </button>
        </form>
      )}

      {message && <p className="mt-3 text-sm text-white/70">{message}</p>}

      <h2 className="text-lg font-semibold mt-10 mb-3">Payment History</h2>
      <table className="w-full text-sm">
        <thead className="text-left text-white/50">
          <tr>
            <th className="pb-2">Type</th>
            <th className="pb-2">Amount</th>
            <th className="pb-2">Balance</th>
            <th className="pb-2">Date</th>
          </tr>
        </thead>
        <tbody>
          {wallet?.transactions.map((tx) => (
            <tr key={tx.id} className="border-t border-white/10">
              <td className="py-2">{tx.type}</td>
              <td className="py-2">{formatPrice(tx.amountCents)}</td>
              <td className="py-2">{formatPrice(tx.balanceAfterCents)}</td>
              <td className="py-2">{new Date(tx.createdAt).toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
