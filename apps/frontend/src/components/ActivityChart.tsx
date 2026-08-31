'use client';

import { TrendChart } from './TrendChart';

interface ActivityRental {
  createdAt: string;
  code: string | null;
}

interface ActivityChartProps {
  rentals: ActivityRental[];
  windowDays: 7 | 30 | 90;
  onWindowChange: (days: 7 | 30 | 90) => void;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function dayKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function bucketRentals(rentals: ActivityRental[], windowDays: number) {
  // Anchored in UTC to match dayKey's toISOString()-derived keys — local
  // midnight (e.g. `today.setHours(0,0,0,0)`) drifts to the *previous*
  // UTC calendar day for any viewer whose timezone is ahead of UTC, which
  // silently dropped every rental created "today" from the chart.
  const now = new Date();
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const buckets = Array.from({ length: windowDays }, (_, i) => {
    const d = new Date(today.getTime() - (windowDays - 1 - i) * DAY_MS);
    return { key: dayKey(d), date: d, total: 0, received: 0 };
  });
  const byKey = new Map(buckets.map((b) => [b.key, b]));

  for (const r of rentals) {
    const key = dayKey(new Date(r.createdAt));
    const bucket = byKey.get(key);
    if (!bucket) continue;
    bucket.total += 1;
    if (r.code) bucket.received += 1;
  }

  return buckets;
}

export function ActivityChart({ rentals, windowDays, onWindowChange }: ActivityChartProps) {
  const buckets = bucketRentals(rentals, windowDays);

  return (
    <TrendChart
      title="Verification Activity"
      subtitle="Your SMS verification activity over time (recent rentals)"
      windowDays={windowDays}
      onWindowChange={onWindowChange}
      labels={buckets.map((b) => b.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))}
      series={[
        // SMS Received drawn first, Rentals last (on top) — matches the original z-order.
        { label: 'SMS Received', color: '#10B981', dashed: true, values: buckets.map((b) => b.received) },
        { label: 'Rentals', color: '#6366F1', values: buckets.map((b) => b.total) },
      ]}
      emptyMessage="No rental activity in this window yet."
    />
  );
}
