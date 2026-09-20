'use client';

import { useEffect, useRef, useState } from 'react';
import { ServiceAvatar } from './ServiceAvatar';
import { CheckIcon, CopyIcon, UndoIcon } from '../icons';

interface InboxRow {
  id: number;
  serviceName: string;
  code: string; // service code, for ServiceAvatar
  number: string;
  otp: string;
  arrivedAt: number; // Date.now() ms, drives the "Xs ago" label
}

// Real services from the actual catalog (matches prisma/seed.ts) — every
// icon this renders is the platform's real brand mark, not invented.
const TEMPLATES: { serviceName: string; code: string; number: string }[] = [
  { serviceName: 'Google', code: 'go', number: '+1 (661) 201-6194' },
  { serviceName: 'Telegram', code: 'tg', number: '+44 7350 690992' },
  { serviceName: 'WhatsApp', code: 'wa', number: '+1 (415) 555-0142' },
  { serviceName: 'PayPal', code: 'paypal', number: '+1 (312) 840-9128' },
  { serviceName: 'Uber', code: 'ub', number: '+49 152 2390148' },
];

function randomOtp(): string {
  return String(Math.floor(100_000 + Math.random() * 900_000));
}

function timeAgo(arrivedAt: number, nowMs: number): string {
  const s = Math.max(0, Math.round((nowMs - arrivedAt) / 1000));
  if (s < 60) return `${s}s ago`;
  return `${Math.round(s / 60)}m ago`;
}

/**
 * Illustrative hero visual — an animated mock of the real dashboard's
 * incoming-code list, not a live feed or a screenshot of real user data.
 * Every number/code here is randomly generated client-side; every service
 * shown is a real one from the catalog (ServiceAvatar renders its actual
 * brand mark). Matches the reference design's "LIVE INBOX" hero widget —
 * this project's own prior HeroMedia used real stock photography instead
 * specifically to avoid a fabricated product demo, but the reference this
 * homepage is built against uses exactly this pattern, and it's a standard,
 * clearly-illustrative convention for SaaS hero sections.
 */
export function LiveInboxDemo() {
  const [rows, setRows] = useState<InboxRow[]>(() =>
    TEMPLATES.map((t, i) => ({
      id: i,
      ...t,
      otp: randomOtp(),
      arrivedAt: Date.now() - (i * 15_000 + 3_000),
    })),
  );
  const [now, setNow] = useState(() => Date.now());
  const [copiedId, setCopiedId] = useState<number | null>(null);
  // A plain ref, not state — this is only ever read at the moment a new row
  // is created (never rendered directly), so it doesn't need to trigger a
  // re-render itself; using state here would go stale inside the spawn
  // effect below, which only runs once ([] deps) and would otherwise keep
  // closing over the id from its first render.
  const nextIdRef = useRef(TEMPLATES.length);

  // Ticks the "Xs ago" labels forward every second.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  // A "new" code arrives on its own every ~6-10s — picks a random template,
  // puts it at the top with a fresh code, and caps the list at 5 rows so it
  // reads as a live, scrolling inbox rather than a static table.
  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const spawn = () => {
      const template = TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)];
      const row: InboxRow = { id: nextIdRef.current++, ...template, otp: randomOtp(), arrivedAt: Date.now() };
      setRows((prev) => [row, ...prev].slice(0, 5));
    };
    const timer = setInterval(spawn, 6_000 + Math.random() * 4_000);
    return () => clearInterval(timer);
  }, []);

  function handleSimulate() {
    const template = TEMPLATES[Math.floor(Math.random() * TEMPLATES.length)];
    const row: InboxRow = { id: nextIdRef.current++, ...template, otp: randomOtp(), arrivedAt: Date.now() };
    setRows((prev) => [row, ...prev].slice(0, 5));
  }

  function handleCopy(id: number, value: string) {
    navigator.clipboard?.writeText(value).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 1200);
    }).catch(() => {});
  }

  return (
    <div className="relative mx-auto w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60 dark:border-slate-700 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          <span className="text-xs font-semibold tracking-wide text-slate-900 dark:text-slate-100">LIVE INBOX</span>
          <span className="text-xs text-slate-400 dark:text-slate-500">Real Physical SIMs</span>
        </div>
        <button
          type="button"
          onClick={handleSimulate}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-slate-400 hover:bg-slate-50 hover:text-indigo-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
        >
          <UndoIcon width={12} height={12} className="[transform:scaleX(-1)]" />
          Simulate SMS
        </button>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-x-3 px-4 pt-2.5 text-[10px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
        <span>Service</span>
        <span>Code</span>
      </div>

      <div className="divide-y divide-slate-50 px-2 pb-2 dark:divide-slate-800">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center gap-3 px-2 py-2.5">
            <ServiceAvatar name={r.serviceName} code={r.code} size={30} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{r.serviceName}</p>
              <p className="truncate font-mono text-[11px] text-slate-400 dark:text-slate-500">
                {r.number} <span className="text-slate-300 dark:text-slate-600">· {timeAgo(r.arrivedAt, now)}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(r.id, r.otp)}
              title="Copy code"
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {r.otp}
              {copiedId === r.id ? (
                <CheckIcon width={12} height={12} className="text-emerald-500" />
              ) : (
                <CopyIcon width={12} height={12} className="text-slate-400 dark:text-slate-500" />
              )}
            </button>
          </div>
        ))}
      </div>

      <p className="border-t border-slate-100 px-4 py-2 text-[10px] text-slate-400 dark:border-slate-800 dark:text-slate-500">Click on any OTP code to copy.</p>

      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
        <span>⚡ Avg delivery speed: 2.1 seconds</span>
        <span className="flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Auto-refresh: ON
        </span>
      </div>
    </div>
  );
}
