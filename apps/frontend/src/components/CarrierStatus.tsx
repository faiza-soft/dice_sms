'use client';

import { useEffect, useState } from 'react';

/** Live health check, not a hardcoded claim — same idea as /status, polled quietly in the sidebar footer. */
export function CarrierStatus() {
  const [ok, setOk] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    function check() {
      fetch('/api/health', { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : { ok: false }))
        .then((data) => {
          if (!cancelled) setOk(Boolean(data.ok));
        })
        .catch(() => {
          if (!cancelled) setOk(false);
        });
    }
    check();
    const interval = setInterval(check, 30_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const label = ok === null ? 'Checking…' : ok ? 'Carrier Network Live' : 'Degraded';
  const dotClass = ok === null ? 'bg-slate-500' : ok ? 'bg-emerald-400' : 'bg-amber-400';

  return (
    <div className="flex items-center gap-2 rounded-lg border border-slate-800/60 px-2.5 py-2 text-xs">
      <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
      <span className="text-slate-400">{label}</span>
    </div>
  );
}
