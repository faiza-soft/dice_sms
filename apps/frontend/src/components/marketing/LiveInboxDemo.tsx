'use client';

import { useEffect, useState } from 'react';
import { ServiceAvatar } from './ServiceAvatar';
import { CopyIcon, BoltIcon } from '../icons';

interface DemoRow {
  name: string;
  code: string;
  number: string;
  otp: string;
  age: string;
  delayMs: number;
}

// Numbers/codes/timestamps here are illustrative placeholders (clearly
// labeled "Demo" below) — service names are real catalog entries passed in
// as props, never invented.
const DEMO_NUMBERS = ['+1 661 201 6194', '+1 415 555 0142', '+1 312 840 9128', '+1 202 555 0148', '+1 646 555 0173'];
const DEMO_OTPS = ['591 034', '449 201', '820 491', '104 552', '739 201'];
const DEMO_AGES = ['3s ago', '18s ago', '34s ago', '52s ago', '1m ago'];

/** Multi-row animated demo of the dashboard's live rental view — clearly a UI demo, not a claim about real traffic. */
export function LiveInboxDemo({ services }: { services: { name: string; code: string }[] }) {
  const rows: DemoRow[] = services.slice(0, 5).map((s, i) => ({
    name: s.name,
    code: s.code,
    number: DEMO_NUMBERS[i % DEMO_NUMBERS.length],
    otp: DEMO_OTPS[i % DEMO_OTPS.length],
    age: DEMO_AGES[i % DEMO_AGES.length],
    delayMs: i * 1200,
  }));

  const rowCount = rows.length;
  // Lazy initializer (runs during render, not as a post-mount effect). The
  // first row starts already "received" so the very first paint reads as a
  // live, in-progress inbox rather than an inert list of spinners — a
  // reduced-motion visitor gets every row already "received" instead, so
  // the effect below can skip that case entirely rather than setting state
  // from inside itself.
  const [receivedIdx, setReceivedIdx] = useState<Set<number>>(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? new Set(Array.from({ length: rowCount }, (_, i) => i))
      : new Set(rowCount > 0 ? [0] : []),
  );
  // Bumped once per full waiting→received→reset cycle (or on a manual
  // "Simulate" click), purely to re-run the effect below — its value is
  // never read.
  const [cycle, setCycle] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cycleLengthMs = 900 + (rowCount - 1) * 1200 + 3200;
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

  function handleCopy(otp: string) {
    navigator.clipboard?.writeText(otp.replace(/\s/g, '')).catch(() => undefined);
    setCopied(otp);
    setTimeout(() => setCopied((c) => (c === otp ? null : c)), 1500);
  }

  function handleSimulate() {
    setReceivedIdx(new Set());
    setCycle((c) => c + 1);
  }

  if (rows.length === 0) return null;

  return (
    <div className="relative mx-auto w-full max-w-md">
      <div className="relative rounded-3xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-200/60">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <span className="h-2 w-2 rounded-full bg-emerald-500" /> LIVE INBOX
          </span>
          <button
            type="button"
            onClick={handleSimulate}
            className="flex items-center gap-1.5 rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:border-indigo-300 hover:text-indigo-600"
          >
            <BoltIcon width={11} height={11} /> Simulate SMS
          </button>
        </div>

        <div className="mt-4 space-y-2">
          {rows.map((row, i) => {
            const received = receivedIdx.has(i);
            return (
              <div key={row.code} className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-2.5">
                <ServiceAvatar name={row.name} code={row.code} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-baseline gap-1.5 truncate text-sm font-medium text-slate-900">
                    {row.name} <span className="text-[11px] font-normal text-slate-400">{row.age}</span>
                  </p>
                  <p className="truncate font-mono text-xs text-slate-400">{row.number}</p>
                </div>
                <div className="text-right">
                  {received ? (
                    <button
                      type="button"
                      onClick={() => handleCopy(row.otp)}
                      className="flex items-center gap-1.5 font-mono text-sm font-semibold text-emerald-600 hover:text-emerald-700"
                      title="Copy code"
                    >
                      {copied === row.otp ? 'Copied' : row.otp}
                      <CopyIcon width={12} height={12} />
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-amber-600">
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" /> Waiting
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-4 text-center text-[11px] text-slate-400">
          Demo preview — sign up to see your own dashboard.
        </p>
      </div>
    </div>
  );
}
