'use client';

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
const WINDOW_OPTIONS: (7 | 30 | 90)[] = [7, 30, 90];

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
  const maxValue = Math.max(1, ...buckets.map((b) => Math.max(b.total, b.received)));

  const width = 600;
  const height = 180;
  const padLeft = 28;
  const padBottom = 20;
  const plotWidth = width - padLeft - 8;
  const plotHeight = height - padBottom - 8;

  const stepX = buckets.length > 1 ? plotWidth / (buckets.length - 1) : 0;
  const pointFor = (value: number, i: number) => {
    const x = padLeft + stepX * i;
    const y = 8 + plotHeight - (value / maxValue) * plotHeight;
    return `${x},${y}`;
  };

  const totalPoints = buckets.map((b, i) => pointFor(b.total, i)).join(' ');
  const receivedPoints = buckets.map((b, i) => pointFor(b.received, i)).join(' ');
  const hasData = buckets.some((b) => b.total > 0);

  const labelEvery = Math.max(1, Math.ceil(buckets.length / 7));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Verification Activity</h2>
          <p className="text-xs text-slate-500">Your SMS verification activity over time (recent rentals)</p>
        </div>
        <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs">
          {WINDOW_OPTIONS.map((opt) => (
            <button
              key={opt}
              onClick={() => onWindowChange(opt)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                windowDays === opt ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {opt} Days
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-indigo-600" /> Rentals
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> SMS Received
        </span>
      </div>

      <div className="mt-2">
        {hasData ? (
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Verification activity chart">
            {[0, 0.5, 1].map((t) => (
              <line
                key={t}
                x1={padLeft}
                x2={width - 8}
                y1={8 + plotHeight * t}
                y2={8 + plotHeight * t}
                stroke="#E2E8F0"
                strokeWidth={1}
              />
            ))}
            <polyline points={receivedPoints} fill="none" stroke="#10B981" strokeWidth={2} strokeDasharray="4 4" />
            <polyline points={totalPoints} fill="none" stroke="#6366F1" strokeWidth={2} />
            {buckets.map((b, i) =>
              i % labelEvery === 0 ? (
                <text key={b.key} x={padLeft + stepX * i} y={height - 4} fontSize={9} fill="#94A3B8" textAnchor="middle">
                  {b.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                </text>
              ) : null,
            )}
          </svg>
        ) : (
          <p className="py-10 text-center text-sm text-slate-400">No rental activity in this window yet.</p>
        )}
      </div>
    </div>
  );
}
