import Link from 'next/link';
import { TX_LABELS } from '@/lib/dashboardFormat';
import { formatPrice } from '@/lib/format';

interface ActivityRow {
  id: string;
  type: string;
  amountCents: number;
  createdAt: string;
  userEmail: string;
}

/**
 * Platform-wide counterpart to the client dashboard's RecentActivity —
 * same card pattern, but the last 8 transactions across every user
 * instead of just the signed-in user's own. Real data, one server-side
 * fetch (admin-overview.service.ts); no live polling — a page reload
 * gets a fresh snapshot, same as every other Overview number.
 */
export function AdminRecentActivity({ activity }: { activity: ActivityRow[] }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recent Activity</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Latest transactions across every user</p>
        </div>
        <Link href="/admin/payments" className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          All Payments
        </Link>
      </div>

      {activity.length === 0 ? (
        <p className="mt-6 text-center text-sm text-slate-400 dark:text-slate-500">No transactions yet.</p>
      ) : (
        <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
          {activity.map((tx) => (
            <div key={tx.id} className="flex items-center justify-between py-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium text-slate-900 dark:text-slate-100">{TX_LABELS[tx.type] ?? tx.type}</p>
                <p className="truncate text-xs text-slate-400 dark:text-slate-500">
                  {tx.userEmail} ·{' '}
                  {/* suppressHydrationWarning: renders in the viewer's own timezone, which the
                      server can't know ahead of time — corrects itself instantly on mount. */}
                  <span suppressHydrationWarning>{new Date(tx.createdAt).toLocaleString()}</span>
                </p>
              </div>
              <p
                className={`shrink-0 pl-3 font-semibold tabular-nums ${
                  tx.amountCents >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {tx.amountCents >= 0 ? '+' : ''}
                {formatPrice(tx.amountCents)}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
