'use client';

import { useEffect } from 'react';
import { TX_LABELS, formatPrice, type WalletData } from '@/lib/dashboardFormat';
import { useWalletPolling, useWalletStore } from '@/stores/walletStore';

export function RecentActivity({ initialWallet }: { initialWallet: WalletData | null }) {
  const transactions = useWalletStore((s) => s.transactions);
  useWalletPolling();

  useEffect(() => {
    if (initialWallet) useWalletStore.getState().hydrate(initialWallet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Recent Activity</h2>
          <p className="text-xs text-slate-500">Latest transactions and account movements</p>
        </div>
        <a href="/payments" className="text-xs font-medium text-indigo-600 hover:underline">
          All Transactions
        </a>
      </div>

      {transactions.length === 0 ? (
        <p className="mt-6 text-center text-sm text-slate-400">No transactions yet.</p>
      ) : (
        <div className="mt-3 divide-y divide-slate-100">
          {transactions.slice(0, 5).map((tx) => (
            <div key={tx.id} className="flex items-center justify-between py-3 text-sm">
              <div>
                <p className="font-medium text-slate-900">{TX_LABELS[tx.type] ?? tx.type}</p>
                <p className="text-xs text-slate-400">{new Date(tx.createdAt).toLocaleString()}</p>
              </div>
              <p className={`font-semibold tabular-nums ${tx.amountCents >= 0 ? 'text-emerald-600' : 'text-slate-900'}`}>
                {tx.amountCents >= 0 ? '+' : ''}
                {formatPrice(tx.amountCents)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
