'use client';

/**
 * Pure SVG line-chart renderer, extracted from ActivityChart so the same
 * rendering code serves both the client dashboard's per-user activity
 * chart (bucketed client-side from raw rentals) and the admin Overview's
 * platform-wide trend chart (bucketed server-side, since summing every
 * user's transactions client-side would ship far too much data to the
 * browser). This component only draws — it never buckets or fetches.
 */
export interface TrendSeries {
  label: string;
  color: string;
  dashed?: boolean;
  values: number[];
}

interface TrendChartProps {
  title: string;
  subtitle: string;
  /** One label per data point (e.g. "Aug 24") — same length as every series' values array. */
  labels: string[];
  series: TrendSeries[];
  windowDays: 7 | 30 | 90;
  onWindowChange: (days: 7 | 30 | 90) => void;
  emptyMessage: string;
}

const WINDOW_OPTIONS: (7 | 30 | 90)[] = [7, 30, 90];

export function TrendChart({ title, subtitle, labels, series, windowDays, onWindowChange, emptyMessage }: TrendChartProps) {
  const maxValue = Math.max(1, ...series.flatMap((s) => s.values));
  const hasData = series.some((s) => s.values.some((v) => v > 0));

  const width = 600;
  const height = 180;
  const padLeft = 28;
  const padBottom = 20;
  const plotWidth = width - padLeft - 8;
  const plotHeight = height - padBottom - 8;

  const count = labels.length;
  const stepX = count > 1 ? plotWidth / (count - 1) : 0;
  const pointFor = (value: number, i: number) => {
    const x = padLeft + stepX * i;
    const y = 8 + plotHeight - (value / maxValue) * plotHeight;
    return `${x},${y}`;
  };

  const labelEvery = Math.max(1, Math.ceil(count / 7));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
        <div className="flex rounded-lg border border-slate-200 p-0.5 text-xs dark:border-slate-700">
          {WINDOW_OPTIONS.map((opt) => (
            <button
              key={opt}
              onClick={() => onWindowChange(opt)}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                windowDays === opt
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              {opt} Days
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500 dark:text-slate-400">
        {series.map((s) => (
          <span key={s.label} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.color }} /> {s.label}
          </span>
        ))}
      </div>

      <div className="mt-2">
        {hasData ? (
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={title}>
            {[0, 0.5, 1].map((t) => (
              <line
                key={t}
                x1={padLeft}
                x2={width - 8}
                y1={8 + plotHeight * t}
                y2={8 + plotHeight * t}
                stroke="currentColor"
                strokeWidth={1}
                className="text-slate-200 dark:text-slate-800"
              />
            ))}
            {series.map((s) => (
              <polyline
                key={s.label}
                points={s.values.map((v, i) => pointFor(v, i)).join(' ')}
                fill="none"
                stroke={s.color}
                strokeWidth={2}
                strokeDasharray={s.dashed ? '4 4' : undefined}
              />
            ))}
            {labels.map((label, i) =>
              i % labelEvery === 0 ? (
                <text
                  key={label + i}
                  x={padLeft + stepX * i}
                  y={height - 4}
                  fontSize={9}
                  fill="currentColor"
                  textAnchor="middle"
                  className="text-slate-400 dark:text-slate-500"
                >
                  {label}
                </text>
              ) : null,
            )}
          </svg>
        ) : (
          <p className="py-10 text-center text-sm text-slate-400 dark:text-slate-500">{emptyMessage}</p>
        )}
      </div>
    </div>
  );
}
