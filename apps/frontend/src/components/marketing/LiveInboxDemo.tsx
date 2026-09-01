'use client';

import { useEffect, useState } from 'react';
import { ServiceAvatar } from './ServiceAvatar';

interface DemoRow {
  name: string;
  code: string;
  number: string;
  otp: string;
  delayMs: number;
}

// Numbers/codes here are illustrative placeholders (same treatment as the
// single-card HeroVisual this replaces) — service names are real catalog
// entries passed in as props, never invented.
const DEMO_NUMBERS = ['+1 202 555 0148', '+44 7911 123456', '+1 415 555 0192'];
const DEMO_OTPS = ['482 913', '104 552', '739 201'];

/** Multi-row animated demo of the dashboard's live rental view — clearly a UI demo, not a claim about real traffic. */
export function LiveInboxDemo({ services }: { services: { name: string; code: string }[] }) {
  const rows: DemoRow[] = services.slice(0, 3).map((s, i) => ({
    name: s.name,
    code: s.code,
    number: DEMO_NUMBERS[i % DEMO_NUMBERS.length],
    otp: DEMO_OTPS[i % DEMO_OTPS.length],
    delayMs: i * 1400,
  }));

  const rowCount = rows.length;
  // Lazy initializer (runs during render, not as a post-mount effect) — a
  // reduced-motion visitor gets every row already "received" on first
  // paint, so the effect below can skip that case entirely instead of
  // setting state from inside itself.
  const [receivedIdx, setReceivedIdx] = useState<Set<number>>(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? new Set(Array.from({ length: rowCount }, (_, i) => i))
      : new Set(),
  );
  // Bumped once per full waiting→received→reset cycle, purely to re-run the
  // effect below and start the next cycle — its value is never read.
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cycleLengthMs = 900 + (rowCount - 1) * 1400 + 3000;
    const timers = rows.map((row, i) =>
      setTimeout(() => setReceivedIdx((prev) => new Set(prev).add(i)), 900 + row.delayMs),
    );
    const resetTimer = setTimeout(() => {
      setReceivedIdx(new Set());
      setCycle((c) => c + 1);
    }, cycleLengthMs);
    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(resetTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cycle]);

  if (rows.length === 0) return null;

  return (
    <div className="relative mx-auto w-full max-w-md" aria-hidden="true">
      <div className="absolute inset-0 -z-10 rounded-[2rem] bg-gradient-to-br from-cyan-500/30 via-violet-500/25 to-cyan-400/20 blur-2xl" />
      <div
        aria-hidden="true"
        className="absolute inset-x-6 -top-3 -z-[5] h-full rounded-3xl border border-white/10 bg-white/5 shadow-xl backdrop-blur-sm"
        style={{ transform: 'rotate(-3deg)' }}
      />

      <div className="relative rounded-3xl border border-white/10 bg-slate-900/70 p-5 shadow-2xl shadow-cyan-950/30 backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-xs font-medium text-slate-400">
            <span className="h-2 w-2 rounded-full bg-cyan-400" /> Live rental view
          </span>
          <span className="rounded-full bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-500">Demo</span>
        </div>

        <div className="mt-4 space-y-2.5">
          {rows.map((row, i) => {
            const received = receivedIdx.has(i);
            return (
              <div
                key={row.code}
                className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3"
              >
                <ServiceAvatar name={row.name} code={row.code} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-100">{row.name}</p>
                  <p className="truncate font-mono text-xs text-slate-500">{row.number}</p>
                </div>
                <div className="text-right">
                  {received ? (
                    <span className="font-mono text-sm font-semibold text-emerald-400">{row.otp}</span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-amber-400">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" /> Waiting
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-500">
          Illustrative preview — sign up to see your own dashboard.
        </p>
      </div>
    </div>
  );
}
