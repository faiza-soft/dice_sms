'use client';

import { useEffect, useState } from 'react';
import { ActivityChart } from '@/components/ActivityChart';
import { StatCard } from '@/components/StatCard';
import { MessageSquareIcon, PhoneIcon, PlusIcon, UsersIcon, WalletIcon } from '@/components/icons';
import { formatPrice } from '@/lib/format';
import { CHARGED_STATUSES, type Rental, type WalletData } from '@/lib/dashboardFormat';
import { useRentalsPolling, useRentalsStore } from '@/stores/rentalsStore';
import { useWalletPolling, useWalletStore } from '@/stores/walletStore';

export function DashboardStats({
  initialRentals,
  initialWallet,
  referredCount,
}: {
  initialRentals: Rental[];
  initialWallet: WalletData | null;
  referredCount: number;
}) {
  const rentals = useRentalsStore((s) => s.rentals);
  const balanceCents = useWalletStore((s) => s.balanceCents);
  const transactions = useWalletStore((s) => s.transactions);
  useRentalsPolling();
  useWalletPolling();

  const [chartWindow, setChartWindow] = useState<7 | 30 | 90>(7);

  // Server-fetched initial data hydrates the shared stores once on mount —
  // after that, the stores (and their shared polling) are the source of
  // truth for every component reading them, on this page or any other.
  useEffect(() => {
    useRentalsStore.getState().hydrate(initialRentals);
    if (initialWallet) useWalletStore.getState().hydrate(initialWallet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeCount = rentals.filter((r) => r.status === 'WAITING').length;
  const receivedCount = rentals.filter((r) => r.code !== null).length;
  const successRate = rentals.length > 0 ? Math.round((receivedCount / rentals.length) * 100) : null;
  const totalSpentCents = rentals
    .filter((r) => CHARGED_STATUSES.has(r.status))
    .reduce((sum, r) => sum + r.costCents, 0);

  const depositedCents = transactions
    .filter((t) => t.type === 'DEPOSIT')
    .reduce((sum, t) => sum + t.amountCents, 0);
  const lastTransaction = transactions[0];

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Available Balance"
          value={balanceCents !== null ? formatPrice(balanceCents) : '—'}
          subtext="Live balance"
          icon={<WalletIcon />}
          accent="emerald"
        />
        <StatCard
          label="Orders"
          value={String(rentals.length)}
          subtext={successRate !== null ? `${successRate}% verification rate` : 'No orders yet'}
          subtextTone="positive"
          icon={<MessageSquareIcon />}
          accent="indigo"
        />
        <StatCard
          label="Active Rentals"
          value={String(activeCount).padStart(2, '0')}
          subtext={`${rentals.length} all-time rentals`}
          icon={<PhoneIcon />}
          accent="sky"
          href="/rentals"
        />
        <StatCard
          label="Referrals"
          value={String(referredCount)}
          subtext="Friends invited"
          icon={<UsersIcon />}
          accent="amber"
          href="/referrals"
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
        <ActivityChart rentals={rentals} windowDays={chartWindow} onWindowChange={setChartWindow} />

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Wallet</h2>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-600">
              Active
            </span>
          </div>
          <p className="mt-3 text-xs text-slate-500">Available Balance</p>
          <p className="text-2xl font-bold text-slate-900">
            {balanceCents !== null ? formatPrice(balanceCents) : '—'}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
            <div>
              <p className="text-slate-500">Deposited</p>
              <p className="font-semibold text-slate-900">{formatPrice(depositedCents)}</p>
            </div>
            <div>
              <p className="text-slate-500">Total Spent</p>
              <p className="font-semibold text-slate-900">{formatPrice(totalSpentCents)}</p>
            </div>
          </div>

          {lastTransaction && (
            <p className="mt-3 text-xs text-slate-500">
              Last transaction: {formatPrice(lastTransaction.amountCents)} ·{' '}
              {new Date(lastTransaction.createdAt).toLocaleString()}
            </p>
          )}

          <a
            href="/wallet"
            className="mt-4 flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <PlusIcon width={16} height={16} /> Add Funds
          </a>
        </div>
      </div>
    </>
  );
}
