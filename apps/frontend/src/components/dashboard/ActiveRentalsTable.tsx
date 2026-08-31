'use client';

import { useEffect, useState } from 'react';
import { CopyIcon, XIcon } from '@/components/icons';
import { countryFromPhoneNumber } from '@/lib/phoneCountry';
import { STATUS_STYLES, type Rental } from '@/lib/dashboardFormat';
import { formatTimeLeft } from '@/lib/dashboardFormat';
import { useRentalsPolling, useRentalsStore } from '@/stores/rentalsStore';

export function ActiveRentalsTable({ initialRentals }: { initialRentals: Rental[] }) {
  const rentals = useRentalsStore((s) => s.rentals);
  useRentalsPolling();

  useEffect(() => {
    useRentalsStore.getState().hydrate(initialRentals);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [now, setNow] = useState(() => Date.now());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  async function handleCancel(id: string) {
    await fetch(`/api/rentals/${id}/cancel`, { method: 'POST' });
    useRentalsStore.getState().refresh();
  }

  function handleCopy(id: string, value: string) {
    navigator.clipboard?.writeText(value).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((v) => (v === id ? null : v)), 1500);
    });
  }

  const activeRentals = rentals.filter((r) => r.status === 'WAITING');

  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Active &amp; Waiting Rentals</h2>
          <p className="text-xs text-slate-500">Real-time numbers currently listening for incoming SMS codes</p>
        </div>
        <a href="/rentals" className="text-xs font-medium text-indigo-600 hover:underline">
          View All ({rentals.length})
        </a>
      </div>

      {activeRentals.length === 0 ? (
        <p className="mt-6 text-center text-sm text-slate-400">No active rentals — rent a number to get started.</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[840px] text-sm">
            <thead className="text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="pb-2 font-medium">Service</th>
                <th className="pb-2 font-medium">Phone Number</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium">SMS Received</th>
                <th className="pb-2 font-medium">Time Left</th>
                <th className="pb-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {activeRentals.map((r) => {
                const country = countryFromPhoneNumber(r.phoneNumber);
                return (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="py-2.5 font-medium text-slate-900">
                      <span className="inline-flex items-center gap-1.5">
                        {r.serviceName}
                        {r.isLtr && (
                          <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600">LTR</span>
                        )}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        {country && <span title={country.name}>{country.flag}</span>}
                        +{r.phoneNumber}
                        <button onClick={() => handleCopy(r.id, r.phoneNumber)} className="text-slate-400 hover:text-slate-700">
                          <CopyIcon width={13} height={13} />
                        </button>
                        {copiedId === r.id && <span className="text-[10px] text-emerald-600">Copied</span>}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[r.status]}`}>
                        {r.status === 'WAITING' ? 'Waiting' : r.status}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-600">
                      {r.code ? (
                        <span className="inline-flex items-center gap-1 font-mono text-emerald-600">
                          {r.code}
                          <button onClick={() => handleCopy(`code-${r.id}`, r.code!)} className="text-slate-400 hover:text-slate-700">
                            <CopyIcon width={13} height={13} />
                          </button>
                        </span>
                      ) : (
                        <span className="text-slate-400">Waiting…</span>
                      )}
                    </td>
                    <td className="py-2.5 text-amber-600">
                      {r.isLtr && r.autoRenew ? (
                        <span title="Auto-renews daily — this only resets the countdown, it doesn't expire the number.">
                          Renews in {formatTimeLeft(r.expiresAt, now)}
                        </span>
                      ) : (
                        formatTimeLeft(r.expiresAt, now)
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        onClick={() => handleCancel(r.id)}
                        title="Cancel"
                        aria-label="Cancel rental"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                      >
                        <XIcon width={15} height={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
