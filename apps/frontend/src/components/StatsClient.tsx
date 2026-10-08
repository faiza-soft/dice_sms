'use client';

import { useEffect, useState } from 'react';
import { ActivityChart } from './ActivityChart';
import { StatCard } from './StatCard';
import { DashboardPageHeader } from './DashboardPageHeader';
import { BarChartIcon, MessageSquareIcon, PhoneIcon, TrendingUpIcon } from './icons';
import { formatPrice } from '@/lib/format';
import { CHARGED_STATUSES, type Rental } from '@/lib/dashboardFormat';
import { useRentalsPolling, useRentalsStore } from '@/stores/rentalsStore';

const RECENT_WINDOW = 30;

export function StatsClient({ initialRentals, lifetimeTotal }: { initialRentals: Rental[]; lifetimeTotal: number }) {
  const rentals = useRentalsStore((s) => s.rentals);
  useRentalsPolling();

  useEffect(() => {
    useRentalsStore.getState().hydrate({ rentals: initialRentals });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [chartWindow, setChartWindow] = useState<7 | 30 | 90>(30);

  const totalRentals = rentals.length;
  const receivedRentals = rentals.filter((r) => r.smsCodes.length > 0);
  const receivedCount = receivedRentals.length;
  const totalCodesReceived = receivedRentals.reduce((sum, r) => sum + r.smsCodes.length, 0);
  const avgCodesPerReceived = receivedCount > 0 ? (totalCodesReceived / receivedCount).toFixed(1) : null;

  // "Recent" success rate — the last RECENT_WINDOW rentals by creation time,
  // a genuinely different (and more actionable) number than the lifetime
  // rate below: it reflects whether things are working *right now*.
  const recentRentals = [...rentals]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, RECENT_WINDOW);
  const recentSuccessRate =
    recentRentals.length > 0
      ? Math.round((recentRentals.filter((r) => r.smsCodes.length > 0).length / recentRentals.length) * 100)
      : null;

  const totalSpentCents = rentals
    .filter((r) => CHARGED_STATUSES.has(r.status))
    .reduce((sum, r) => sum + r.costCents, 0);
  const avgCostCents = totalRentals > 0 ? Math.round(totalSpentCents / totalRentals) : 0;

  // Per-service success rate — a service's own delivery reliability, not
  // just how often it's rented. Sorted by rental count so the services you
  // actually use most show up first.
  const byService = new Map<string, { total: number; received: number }>();
  for (const r of rentals) {
    const entry = byService.get(r.serviceName) ?? { total: 0, received: 0 };
    entry.total += 1;
    if (r.smsCodes.length > 0) entry.received += 1;
    byService.set(r.serviceName, entry);
  }
  const topServices = [...byService.entries()]
    .map(([service, { total, received }]) => ({ service, total, received, rate: Math.round((received / total) * 100) }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  return (
    <div>
      <DashboardPageHeader title="Stats" subtitle="Your verification activity and spending, at a glance." />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Rentals" value={String(lifetimeTotal)} subtext="Lifetime usage count" icon={<PhoneIcon />} />
        <StatCard
          label="SMS Received"
          value={String(receivedCount)}
          subtext={avgCodesPerReceived !== null ? `${avgCodesPerReceived} avg codes per rental` : 'No codes yet'}
          subtextTone="positive"
          icon={<MessageSquareIcon />}
        />
        <StatCard
          label="Recent Success Rate"
          value={recentSuccessRate !== null ? `${recentSuccessRate}%` : '—'}
          subtext={`Out of last ${recentRentals.length || RECENT_WINDOW} activations`}
          icon={<TrendingUpIcon />}
        />
        <StatCard label="Total Spent" value={formatPrice(totalSpentCents)} subtext={`Average ${formatPrice(avgCostCents)} per rental`} icon={<BarChartIcon />} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
        <ActivityChart rentals={rentals} windowDays={chartWindow} onWindowChange={setChartWindow} />

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Top Service Success Rates</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Delivery success by platform, most-rented first</p>
          <div className="mt-4 space-y-3">
            {topServices.length === 0 && <p className="text-sm text-slate-400 dark:text-slate-500">No rentals yet.</p>}
            {topServices.map(({ service, total, received, rate }) => (
              <div key={service}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {service} <span className="text-slate-400 dark:text-slate-500">({total})</span>
                  </span>
                  <span className="font-medium text-slate-600 dark:text-slate-400">
                    {rate}% <span className="font-normal text-slate-400 dark:text-slate-500">({received}/{total})</span>
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                  <div className="h-1.5 rounded-full bg-indigo-500" style={{ width: `${rate}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
