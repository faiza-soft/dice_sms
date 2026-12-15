'use client';

import { useEffect, useRef, useState } from 'react';
import { Modal } from './Modal';
import { BoltIcon, CheckIcon, CreditCardIcon } from './icons';
import { formatPrice } from '@/lib/format';
import { toErrorMessage } from '@/lib/errorMessage';

const DEPOSIT_MIN_USD = 5;
const PRESET_AMOUNTS = [10, 25, 50, 100, 250];
const STATUS_POLL_MS = 5000;

/** Mirrors the backend's DepositStatus enum. */
type DepositStatus = 'WAITING' | 'CONFIRMING' | 'FINISHED' | 'FAILED' | 'EXPIRED' | 'REVIEW';

interface StartedDeposit {
  id: string;
  checkoutUrl: string;
  amountCents: number;
}

/** Deposit-only modal — used from the top bar's, Wallet's and Payments' "Add Funds" entry points alike. Cryptomus is the only payment method. */
export function AddFundsModal({
  onClose,
  onDeposited,
}: {
  onClose: () => void;
  /** Called once the deposit has really been credited — lets the caller refresh its summary. */
  onDeposited?: () => void;
}) {
  const [depositAmount, setDepositAmount] = useState('25');
  const [depositing, setDepositing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // null while loading. A failed check counts as available: the deposit
  // request itself still reports the real reason if it can't go through.
  const [available, setAvailable] = useState<boolean | null>(null);
  const [started, setStarted] = useState<StartedDeposit | null>(null);
  const [status, setStatus] = useState<DepositStatus>('WAITING');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/wallet/deposit-options', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setAvailable(data?.available !== false);
      })
      .catch(() => {
        if (!cancelled) setAvailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Callers pass a fresh closure on every render — kept in a ref so that
  // doesn't restart the polling below.
  const onDepositedRef = useRef(onDeposited);
  useEffect(() => {
    onDepositedRef.current = onDeposited;
  }, [onDeposited]);

  // The server's own status is the only thing that decides "paid" — a closed
  // checkout tab says nothing about whether money was sent.
  const depositId = started?.id;
  const isOpen = status === 'WAITING' || status === 'CONFIRMING';
  useEffect(() => {
    if (!depositId || !isOpen) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/wallet/deposit/${depositId}`, { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data: { status: DepositStatus } = await res.json();
        if (cancelled) return;
        setStatus(data.status);
        if (data.status === 'FINISHED') onDepositedRef.current?.();
      } catch {
        // transient network error — the next tick tries again
      }
    }, STATUS_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [depositId, isOpen]);

  const depositAmountNumber = Number(depositAmount) || 0;
  const depositAmountCents = Math.round(depositAmountNumber * 100);
  const depositAmountValid = depositAmountNumber >= DEPOSIT_MIN_USD;

  async function handleDeposit(e: React.FormEvent) {
    e.preventDefault();
    if (!depositAmountValid) return;
    setMessage(null);
    setDepositing(true);
    // Opened synchronously, before any await — browsers only trust
    // window.open() as user-initiated inside the click itself, and silently
    // block it after one.
    const popup = window.open('', '_blank');
    popup?.document.write(`<!doctype html>
<html><head><meta charset="utf-8"><title>Preparing checkout…</title>
<style>
  html,body{height:100%;margin:0;display:flex;align-items:center;justify-content:center;
    background:#0f172a;color:#cbd5e1;font-family:system-ui,-apple-system,sans-serif}
  .spinner{width:28px;height:28px;border:3px solid #334155;border-top-color:#6366f1;
    border-radius:50%;animation:spin .8s linear infinite;margin-right:12px}
  @keyframes spin{to{transform:rotate(360deg)}}
  .row{display:flex;align-items:center}
</style></head>
<body><div class="row"><div class="spinner"></div><span>Preparing your checkout…</span></div></body></html>`);
    try {
      const res = await fetch('/api/wallet/deposit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountCents: depositAmountCents }),
      });
      const data = await res.json();
      if (!res.ok || !data.checkoutUrl) {
        popup?.close(); // don't leave a blank tab behind on a failed deposit
        setMessage(toErrorMessage(data.message, 'Could not start a deposit right now.'));
        return;
      }
      setStatus('WAITING');
      setStarted({ id: data.depositId, checkoutUrl: data.checkoutUrl, amountCents: depositAmountCents });
      // If the popup was blocked, the waiting screen's own link is the way in.
      if (popup && !popup.closed) popup.location.href = data.checkoutUrl;
    } catch {
      popup?.close();
      setMessage('Could not start a deposit right now.');
    } finally {
      setDepositing(false);
    }
  }

  return (
    <Modal
      title="Add Funds to Wallet"
      subtitle="Pay with crypto through Cryptomus."
      onClose={onClose}
      maxWidthClassName="max-w-xl"
    >
      {started ? (
        <DepositProgress
          deposit={started}
          status={status}
          onRetry={() => setStarted(null)}
          onClose={onClose}
        />
      ) : available === null ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600 dark:border-slate-700 dark:border-t-indigo-500" />
        </div>
      ) : !available ? (
        <div className="space-y-4 py-6 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            Deposits are temporarily unavailable
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Please try again later. Your current balance still works as usual.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Close
          </button>
        </div>
      ) : (
        <form onSubmit={handleDeposit} className="space-y-5">
          <div>
            <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Select Deposit Amount (USD)</p>
            <div className="grid grid-cols-5 gap-2">
              {PRESET_AMOUNTS.map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setDepositAmount(String(amount))}
                  className={`rounded-lg border px-2 py-2 text-sm font-medium transition-colors ${
                    depositAmountNumber === amount
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-400'
                      : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  ${amount}
                </button>
              ))}
            </div>
            <div className="relative mt-2">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 dark:text-slate-500">$</span>
              <input
                type="number"
                min={DEPOSIT_MIN_USD}
                step="0.01"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                placeholder={`Or enter custom amount (Min $${DEPOSIT_MIN_USD})`}
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-6 pr-3 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
            {!depositAmountValid && depositAmount !== '' && (
              <p className="mt-1 text-xs text-rose-600">Minimum deposit is ${DEPOSIT_MIN_USD}.</p>
            )}
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Payment method</p>
            <div className="flex items-center gap-3 rounded-xl border border-indigo-500 bg-indigo-50/60 p-3 ring-1 ring-indigo-500 dark:bg-indigo-500/10">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
                <CreditCardIcon width={16} height={16} />
              </span>
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Cryptomus</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">BTC, USDT and more — you pick the coin at checkout</p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Processing fee:</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">Added at checkout</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5 dark:border-slate-700">
              <span className="font-medium text-slate-900 dark:text-slate-100">Credited to balance:</span>
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">{formatPrice(depositAmountCents)}</span>
            </div>
            <p className="text-xs text-slate-400 dark:text-slate-500">
              Send the exact amount shown at checkout. If you send less, the payment has to be reviewed before it is credited.
            </p>
          </div>

          {message && <p className="text-sm text-rose-600">{message}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!depositAmountValid || depositing}
              className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <BoltIcon width={14} height={14} />
              {depositing ? 'Opening checkout…' : `Deposit $${depositAmountNumber.toFixed(2)}`}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

const PROGRESS_TEXT: Record<DepositStatus, { title: string; body: string }> = {
  WAITING: {
    title: 'Waiting for your payment',
    body: 'Finish paying in the checkout tab. You can close this window — your balance updates by itself once the payment arrives.',
  },
  CONFIRMING: {
    title: 'Payment seen, not complete yet',
    body: 'The network is still confirming it, or part of the amount is missing — the checkout tab shows which. You can close this window meanwhile.',
  },
  FINISHED: { title: 'Deposit successful', body: 'Your balance has been updated.' },
  FAILED: { title: 'The payment did not go through', body: 'Nothing was added to your balance. If you did send money, please contact support.' },
  EXPIRED: { title: 'This checkout expired', body: 'No payment arrived in time. Start a new deposit to try again.' },
  REVIEW: {
    title: 'Your payment needs a review',
    body: 'The amount we received does not match this deposit. Our team will check it and credit your balance.',
  },
};

function DepositProgress({
  deposit,
  status,
  onRetry,
  onClose,
}: {
  deposit: StartedDeposit;
  status: DepositStatus;
  onRetry: () => void;
  onClose: () => void;
}) {
  const { title, body } = PROGRESS_TEXT[status] ?? PROGRESS_TEXT.WAITING;
  const isOpen = status === 'WAITING' || status === 'CONFIRMING';
  const canRetry = status === 'FAILED' || status === 'EXPIRED';

  return (
    <div className="space-y-4 py-4 text-center" aria-live="polite">
      {isOpen && (
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600 dark:border-slate-700 dark:border-t-indigo-500" />
      )}
      {status === 'FINISHED' && (
        <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
          <CheckIcon width={20} height={20} />
        </span>
      )}
      <div>
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</p>
        <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-slate-100">{formatPrice(deposit.amountCents)}</p>
        <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500 dark:text-slate-400">{body}</p>
      </div>
      <div className="flex justify-center gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Close
        </button>
        {isOpen && (
          <a
            href={deposit.checkoutUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Open checkout
          </a>
        )}
        {canRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
