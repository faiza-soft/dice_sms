'use client';

import { useEffect } from 'react';
import { StatCard } from '@/components/StatCard';
import { MessageSquareIcon, PhoneIcon, UsersIcon, WalletIcon } from '@/components/icons';
import { formatPrice } from '@/lib/format';
import { type Rental, type WalletData } from '@/lib/dashboardFormat';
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
  useRentalsPolling();
  useWalletPolling();

  // Server-fetched initial data hydrates the shared stores once on mount —
  // after that, the stores (and their shared polling) are the source of
  // truth for every component reading them, on this page or any other.
  useEffect(() => {
    useRentalsStore.getState().hydrate({ rentals: initialRentals });
    if (initialWallet) useWalletStore.getState().hydrate(initialWallet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeCount = rentals.filter((r) => r.status === 'WAITING').length;
  const receivedCount = rentals.filter((r) => r.code !== null).length;
  const successRate = rentals.length > 0 ? Math.round((receivedCount / rentals.length) * 100) : null;

  return (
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
  );
}
