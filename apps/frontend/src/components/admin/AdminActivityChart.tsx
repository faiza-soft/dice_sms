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
 * Platform-wide revenue trend for the admin Overview page — the single
 * chart on that page (rental *count* is already covered by the "Active
 * Rentals" stat card above, and combining the two into one chart would
 * mean either flattening one series against the other's scale, since
 * they're different units, or building a second axis this page doesn't
 * need for one extra line).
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
    } catch {
      // transient network error — keep whatever was last on screen
    } finally {
      setLoading(false);
    }
  }

  const labels = trend.points.map((p) => new Date(p.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }));

  return (
    <div className="relative">
      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-white/60 dark:bg-slate-900/60">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600 dark:border-slate-700 dark:border-t-indigo-500" />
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
  );
}
