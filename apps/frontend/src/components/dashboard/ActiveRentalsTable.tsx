'use client';

import { useEffect, useState } from 'react';
import { RentalDetailModal } from '@/components/RentalDetailModal';
import { CheckIcon, EyeIcon } from '@/components/icons';
import { countryFromPhoneNumber } from '@/lib/phoneCountry';
import { STATUS_DOT_STYLES, type Rental } from '@/lib/dashboardFormat';
import { formatTimeLeft } from '@/lib/dashboardFormat';
import { useRentalsPolling, useRentalsStore } from '@/stores/rentalsStore';

export function ActiveRentalsTable({ initialRentals }: { initialRentals: Rental[] }) {
  const rentals = useRentalsStore((s) => s.rentals);
  useRentalsPolling();

  useEffect(() => {
    useRentalsStore.getState().hydrate({ rentals: initialRentals });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [now, setNow] = useState(() => Date.now());
  const [selected, setSelected] = useState<Rental | null>(null);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  // "Active" (server status RECEIVED, per STATUS_DOT_STYLES) and "Waiting"
  // both belong here — the title already promised both, but the filter
  // used to only ever include WAITING.
  const activeRentals = rentals.filter((r) => r.status === 'WAITING' || r.status === 'RECEIVED');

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
          <table className="w-full min-w-[900px] text-sm">
            <thead className="text-left text-xs text-slate-500">
              <tr className="border-b border-slate-100">
                <th className="pb-2 font-medium">Service</th>
                <th className="pb-2 font-medium">Country</th>
                <th className="pb-2 font-medium">Phone Number</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium">SMS Received</th>
                <th className="pb-2 font-medium">Time Left</th>
                <th className="pb-2 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {activeRentals.map((r) => {
                const country = countryFromPhoneNumber(r.phoneNumber);
                const dot = STATUS_DOT_STYLES[r.status];
                const smsCount = r.smsCodes.length;
                return (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="py-3 font-medium text-slate-900">
                      <span className="inline-flex items-center gap-1.5">
                        {r.serviceName}
                        {r.isLtr && (
                          <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-600">LTR</span>
                        )}
                      </span>
                    </td>
                    <td className="py-3 text-slate-600">
                      {country ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span>{country.flag}</span> {country.name}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 text-slate-600">+{r.phoneNumber}</td>
                    <td className="py-3">
                      <span className={`inline-flex items-center gap-1.5 font-medium ${dot.text}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${dot.dot}`} />
                        {dot.label}
                      </span>
                    </td>
                    <td className="py-3 text-slate-600">
                      {smsCount > 0 ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600">
                          <CheckIcon width={13} height={13} />
                          {smsCount} {smsCount === 1 ? 'Code' : 'Codes'}
                        </span>
                      ) : (
                        <span className="text-slate-400">Waiting…</span>
                      )}
                    </td>
                    <td className="py-3 text-amber-600">
                      {r.isLtr && r.autoRenew ? (
                        <span title="Auto-renews daily — this only resets the countdown, it doesn't expire the number.">
                          Renews in {formatTimeLeft(r.expiresAt, now)}
                        </span>
                      ) : (
                        formatTimeLeft(r.expiresAt, now)
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => setSelected(r)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-medium text-indigo-600 hover:bg-indigo-100"
                      >
                        <EyeIcon width={13} height={13} /> View SMS
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <RentalDetailModal
          rental={selected}
          onClose={() => setSelected(null)}
          onChanged={() => useRentalsStore.getState().refresh()}
        />
      )}
    </div>
  );
}
