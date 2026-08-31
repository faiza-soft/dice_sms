import Link from 'next/link';
import { formatPrice } from '@/lib/format';

interface ProviderRow {
  id: string;
  name: string;
  isActive: boolean;
  healthStatus: string;
  liveBalanceCents: number;
}

const HEALTH_DOT: Record<string, string> = {
  healthy: 'bg-emerald-500',
  degraded: 'bg-amber-500',
  down: 'bg-rose-500',
};

/**
 * Every provider account at a glance — Overview previously only showed
 * the single "primary" one via a StatCard. Real data (isActive,
 * healthStatus, liveBalanceCents), same fields AdminProvidersClient's
 * table already shows in full.
 */
export function AdminProviderHealth({ providers }: { providers: ProviderRow[] }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Provider Health</h2>
        <Link href="/admin/providers" className="text-xs font-medium text-indigo-600 hover:underline">
          Manage
        </Link>
      </div>

      {providers.length === 0 ? (
        <p className="mt-6 text-center text-sm text-slate-400">No providers configured.</p>
      ) : (
        <div className="mt-3 divide-y divide-slate-100">
          {providers.map((p) => (
            <div key={p.id} className="flex items-center justify-between py-2.5 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${p.isActive ? (HEALTH_DOT[p.healthStatus] ?? 'bg-slate-300') : 'bg-slate-300'}`}
                  title={p.isActive ? p.healthStatus : 'inactive'}
                />
                <span className="truncate capitalize text-slate-900">{p.name}</span>
              </span>
              <span className="shrink-0 pl-3 text-xs font-medium tabular-nums text-slate-500">{formatPrice(p.liveBalanceCents)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
