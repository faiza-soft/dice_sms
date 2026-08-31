'use client';

import { useState } from 'react';
import { TrendChart } from '@/components/TrendChart';

interface TrendPoint {
  date: string;
  revenueCents: number;
  rentalCount: number;
}

interface TrendData {
  days: number;
  points: TrendPoint[];
}

/**
 * Platform-wide revenue + rental-count trend for the admin Overview page —
 * mirrors the client dashboard's ActivityChart, but the day-bucketing
 * happens server-side (admin-overview.service.ts) since summing every
 * user's transactions client-side would ship far more data than a chart
 * needs. Revenue and rental count are two different units (dollars vs. a
 * count) — plotting them on one shared axis would flatten whichever has
 * the smaller range, so this renders two TrendChart cards side by side
 * with one shared window toggle, rather than forcing both onto one chart
 * the way the single-unit user-side ActivityChart can.
 */
export function AdminActivityChart({ initialTrend }: { initialTrend: TrendData }) {
  const [trend, setTrend] = useState(initialTrend);
  const [windowDays, setWindowDays] = useState<7 | 30 | 90>((initialTrend.days as 7 | 30 | 90) ?? 7);
  const [loading, setLoading] = useState(false);

  async function handleWindowChange(days: 7 | 30 | 90) {
    setWindowDays(days);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/overview/trend?days=${days}`, { cache: 'no-store' });
      if (res.ok) setTrend(await res.json());
    } finally {
      setLoading(false);
    }
  }

  const labels = trend.points.map((p) => new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <div className="relative">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-white/60">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
          </div>
        )}
        <TrendChart
          title="Platform Revenue"
          subtitle="Rental charges collected across every user"
          windowDays={windowDays}
          onWindowChange={handleWindowChange}
          labels={labels}
          series={[{ label: 'Revenue', color: '#10B981', values: trend.points.map((p) => p.revenueCents / 100) }]}
          emptyMessage="No revenue in this window yet."
        />
      </div>
      <div className="relative">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-white/60">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
          </div>
        )}
        <TrendChart
          title="Platform Rentals"
          subtitle="Numbers rented across every user"
          windowDays={windowDays}
          onWindowChange={handleWindowChange}
          labels={labels}
          series={[{ label: 'Rentals', color: '#6366F1', values: trend.points.map((p) => p.rentalCount) }]}
          emptyMessage="No rentals in this window yet."
        />
      </div>
    </div>
  );
}
