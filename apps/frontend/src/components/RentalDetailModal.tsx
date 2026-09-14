'use client';

import { useState } from 'react';
import { Modal } from './Modal';
import { ToggleSwitch } from './ToggleSwitch';
import { CopyIcon, MessageSquareIcon } from './icons';
import { countryFromPhoneNumber } from '@/lib/phoneCountry';
import { STATUS_STYLES, formatPrice, type Rental } from '@/lib/dashboardFormat';
import { mutate } from '@/lib/mutate';

/**
 * Rental-detail view — the "which page(s) exist here" mockup's Telegram
 * Verification modal, built against real fields only: the smsCodes array
 * (rentals.service.ts's toDto now exposes it in full) and the new
 * POST /rentals/:id/finish endpoint. No fabricated "auto-refresh" countdown
 * or extra message metadata beyond what the provider actually returns.
 */
export function RentalDetailModal({
  rental,
  onClose,
  onChanged,
}: {
  rental: Rental;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Local + optimistic rather than reading rental.autoRenew directly: the
  // parent's `rental` prop is a snapshot from whenever the row was clicked
  // and doesn't get refreshed just because onChanged() re-fetched the list
  // behind this still-open modal.
  const [autoRenew, setAutoRenew] = useState(rental.autoRenew);
  const [autoRenewBusy, setAutoRenewBusy] = useState(false);

  const country = countryFromPhoneNumber(rental.phoneNumber);

  function handleCopy(key: string, value: string) {
    navigator.clipboard?.writeText(value).then(() => {
      setCopied(key);
      setTimeout(() => setCopied((v) => (v === key ? null : v)), 1500);
    });
  }

  async function handleFinish() {
    setBusy(true);
    try {
      // mutate() throws (after toasting the failure) on a non-ok response or
      // a network error — previously a bare fetch() with no res.ok check
      // meant the modal closed as if it succeeded even when e.g. a code had
      // just arrived server-side and the backend rejected the finish.
      await mutate(`/api/rentals/${rental.id}/finish`, { method: 'POST' });
      onChanged();
      onClose();
    } catch {
      // mutate() already surfaced the error via toast — leave the modal open.
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    setBusy(true);
    try {
      await mutate(`/api/rentals/${rental.id}/cancel`, { method: 'POST' });
      onChanged();
      onClose();
    } catch {
      // mutate() already surfaced the error via toast — leave the modal open.
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleAutoRenew() {
    const next = !autoRenew;
    setAutoRenew(next); // optimistic — reverted below on failure
    setAutoRenewBusy(true);
    try {
      const res = await fetch(`/api/rentals/${rental.id}/auto-renew`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      });
      if (!res.ok) {
        setAutoRenew(!next);
        return;
      }
      onChanged();
    } catch {
      setAutoRenew(!next);
    } finally {
      setAutoRenewBusy(false);
    }
  }

  return (
    <Modal title={rental.serviceName} subtitle="Rental details" onClose={onClose}>
      <div className="space-y-5">
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
          <div>
            <p className="text-xs text-slate-500">Phone number</p>
            <p className="mt-0.5 flex items-center gap-1.5 font-mono text-sm font-medium text-slate-900">
              {country && <span title={country.name}>{country.flag}</span>}+{rental.phoneNumber}
              <button onClick={() => handleCopy('phone', rental.phoneNumber)} className="text-slate-400 hover:text-slate-700">
                <CopyIcon width={13} height={13} />
              </button>
              {copied === 'phone' && <span className="text-[10px] text-emerald-600">Copied</span>}
            </p>
          </div>
          <span className="flex items-center gap-1.5">
            {rental.isLtr && (
              <span className="rounded-full bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-600">LTR</span>
            )}
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[rental.status]}`}>
              {rental.status === 'WAITING' ? 'Waiting' : rental.status}
            </span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-xs text-slate-500">{rental.isLtr ? 'Price / day' : 'Price'}</p>
            <p className="mt-0.5 font-medium text-slate-900">{formatPrice(rental.costCents)}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">
              {rental.status === 'WAITING' ? (rental.isLtr ? 'Next renewal' : 'Expires') : 'Requested'}
            </p>
            <p className="mt-0.5 font-medium text-slate-900">
              {new Date(rental.status === 'WAITING' ? rental.expiresAt : rental.createdAt).toLocaleString()}
            </p>
          </div>
        </div>

        {rental.isLtr && rental.status === 'WAITING' && (
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
            <div className="pr-3">
              <p className="text-sm font-medium text-slate-700">Auto-renew</p>
              <p className="mt-0.5 text-xs text-slate-400">
                {autoRenew
                  ? `On — ${formatPrice(rental.costCents)} will be charged again at the next renewal.`
                  : 'Off — this number expires at the date above instead of renewing.'}
              </p>
            </div>
            <ToggleSwitch
              checked={autoRenew}
              onChange={handleToggleAutoRenew}
              disabled={autoRenewBusy}
              label={autoRenew ? 'Turn off auto-renew' : 'Turn on auto-renew'}
            />
          </div>
        )}

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">
            Received messages ({rental.smsCodes.length})
          </p>
          {rental.smsCodes.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 py-8 text-center">
              <MessageSquareIcon width={20} height={20} className="text-slate-300" />
              <p className="text-sm text-slate-400">
                {rental.status === 'WAITING' ? 'Waiting for a code to arrive…' : 'No code was received on this rental.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {rental.smsCodes.map((sms, i) => (
                <li key={i} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-mono text-base font-semibold text-emerald-600">
                      {sms.code}
                      <button onClick={() => handleCopy(`code-${i}`, sms.code)} className="text-slate-400 hover:text-slate-700">
                        <CopyIcon width={13} height={13} />
                      </button>
                      {copied === `code-${i}` && <span className="text-[10px] text-emerald-600">Copied</span>}
                    </span>
                    <span className="text-xs text-slate-400">{new Date(sms.receivedAt).toLocaleTimeString()}</span>
                  </div>
                  {sms.fullText && <p className="mt-1.5 text-sm text-slate-500">{sms.fullText}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>

        {rental.status === 'RECEIVED' && (
          <button
            onClick={handleFinish}
            disabled={busy}
            className="w-full rounded-lg bg-indigo-600 py-2.5 font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            {busy ? 'Finishing…' : 'Finish Rental'}
          </button>
        )}
        {rental.status === 'WAITING' && (
          <button
            onClick={handleCancel}
            disabled={busy}
            className="w-full rounded-lg border border-rose-200 py-2.5 font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-50"
          >
            {busy ? 'Cancelling…' : 'Cancel Rental'}
          </button>
        )}
      </div>
    </Modal>
  );
}
