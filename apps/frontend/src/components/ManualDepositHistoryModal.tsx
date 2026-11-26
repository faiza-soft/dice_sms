'use client';

import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { formatPrice } from '@/lib/format';

interface ManualDepositRow {
  id: string;
  claimedAmountCents: number;
  approvedAmountCents: number | null;
  networkCoin: string;
  networkLabel: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewNote: string | null;
  createdAt: string;
}

const STATUS_STYLES: Record<ManualDepositRow['status'], string> = {
  PENDING: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400',
  APPROVED: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
  REJECTED: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400',
};

/**
 * The customer's own view into ManualDepositsService.listOwn() — previously
 * built on the backend but never surfaced anywhere: once the submit toast in
 * AddFundsModal was gone (modal closed, page refreshed), there was no way to
 * check whether a manual deposit was still pending, approved, or rejected
 * short of contacting support. Matters more here than for the automatic
 * gateway flow — that one resolves in seconds via the checkout-popup poll;
 * manual review can take up to the ~30 minutes AddFundsModal itself quotes.
 */
export function ManualDepositHistoryModal({ onClose }: { onClose: () => void }) {
  const [rows, setRows] = useState<ManualDepositRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/wallet/manual-deposits', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        if (!cancelled) setRows(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load your deposit requests.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Modal title="My Manual Deposit Requests" subtitle="Status of crypto deposits you've submitted for review." onClose={onClose}>
      <div className="max-h-[60vh] space-y-3 overflow-y-auto">
        {rows === null && !error && <p className="py-6 text-center text-sm text-slate-400 dark:text-slate-500">Loading…</p>}
        {error && <p className="py-6 text-center text-sm text-rose-600">{error}</p>}
        {rows !== null && rows.length === 0 && (
          <p className="py-6 text-center text-sm text-slate-400 dark:text-slate-500">No manual deposit requests yet.</p>
        )}
        {rows?.map((r) => (
          <div key={r.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {formatPrice(r.claimedAmountCents)}
                  <span className="ml-1.5 font-normal text-slate-400 dark:text-slate-500">
                    {r.networkCoin} ({r.networkLabel})
                  </span>
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500" suppressHydrationWarning>
                  {new Date(r.createdAt).toLocaleString()}
                </p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[r.status]}`}>{r.status}</span>
            </div>
            {r.status === 'APPROVED' && r.approvedAmountCents !== null && r.approvedAmountCents !== r.claimedAmountCents && (
              <p className="mt-2 text-xs text-emerald-600 dark:text-emerald-400">Credited: {formatPrice(r.approvedAmountCents)}</p>
            )}
            {r.status === 'REJECTED' && r.reviewNote && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Reason: {r.reviewNote}</p>
            )}
          </div>
        ))}
      </div>
    </Modal>
  );
}
