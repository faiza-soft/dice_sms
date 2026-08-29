'use client';

import { useEffect, useState } from 'react';
import { ActivityChart } from './ActivityChart';
import { StatCard } from './StatCard';
import { BarChartIcon, MessageSquareIcon, PhoneIcon, TrendingUpIcon } from './icons';
import { formatPrice } from '@/lib/format';
import { CHARGED_STATUSES, type Rental } from '@/lib/dashboardFormat';
import { useRentalsPolling, useRentalsStore } from '@/stores/rentalsStore';

export function StatsClient({ initialRentals }: { initialRentals: Rental[] }) {
  const rentals = useRentalsStore((s) => s.rentals);
  useRentalsPolling();

  useEffect(() => {
    useRentalsStore.getState().hydrate(initialRentals);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [chartWindow, setChartWindow] = useState<7 | 30 | 90>(30);

  const totalRentals = rentals.length;
  const receivedCount = rentals.filter((r) => r.code !== null).length;
  const successRate = totalRentals > 0 ? Math.round((receivedCount / totalRentals) * 100) : null;
  const totalSpentCents = rentals
    .filter((r) => CHARGED_STATUSES.has(r.status))
    .reduce((sum, r) => sum + r.costCents, 0);
  const avgCostCents = totalRentals > 0 ? Math.round(totalSpentCents / totalRentals) : 0;

  const byService = new Map<string, number>();
  for (const r of rentals) byService.set(r.serviceName, (byService.get(r.serviceName) ?? 0) + 1);
  const topServices = [...byService.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxServiceCount = Math.max(1, ...topServices.map(([, count]) => count));

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-xl font-bold text-slate-900">Stats</h1>
        <p className="mt-0.5 text-sm text-slate-500">Your verification activity and spending, at a glance.</p>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Rentals" value={String(totalRentals)} subtext="Across all time" icon={<PhoneIcon />} />
        <StatCard
          label="SMS Received"
          value={String(receivedCount)}
          subtext={successRate !== null ? `${successRate}% success rate` : 'No rentals yet'}
          subtextTone="positive"
          icon={<MessageSquareIcon />}
        />
        <StatCard label="Total Spent" value={formatPrice(totalSpentCents)} subtext="On completed rentals" icon={<TrendingUpIcon />} />
        <StatCard label="Avg. Cost / Rental" value={formatPrice(avgCostCents)} subtext="Per number rented" icon={<BarChartIcon />} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_320px]">
        <ActivityChart rentals={rentals} windowDays={chartWindow} onWindowChange={setChartWindow} />

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-900">Most Used Services</h2>
          <p className="text-xs text-slate-500">By number of rentals</p>
          <div className="mt-4 space-y-3">
            {topServices.length === 0 && <p className="text-sm text-slate-400">No rentals yet.</p>}
            {topServices.map(([service, count]) => (
              <div key={service}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{service}</span>
                  <span className="text-slate-400">{count}</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100">
                  <div
                    className="h-1.5 rounded-full bg-indigo-500"
                    style={{ width: `${(count / maxServiceCount) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
