'use client';

import { useState } from 'react';
import { Modal } from './Modal';
import { BoltIcon, CreditCardIcon } from './icons';
import { formatPrice } from '@/lib/format';
import { toErrorMessage } from '@/lib/errorMessage';

const DEPOSIT_MIN_USD = 5;
const PRESET_AMOUNTS = [10, 25, 50, 100, 250];

/**
 * Shared deposit (+ optional transfer) modal — used from Wallet's "Add
 * Funds" (both tabs) and Payments' "Deposit Funds" (deposit only, matching
 * that page's narrower purpose: it's a deposit-history page, transfers
 * don't belong there).
 */
export function AddFundsModal({
  onClose,
  onDeposited,
  onTransferred,
  showTransferTab = true,
}: {
  onClose: () => void;
  /** Called once a deposit has actually started (address/amount returned) — lets the caller refresh its summary. */
  onDeposited?: () => void;
  onTransferred?: () => void;
  showTransferTab?: boolean;
}) {
  const [modalTab, setModalTab] = useState<'deposit' | 'transfer'>('deposit');
  const [depositAmount, setDepositAmount] = useState('25');
  const [depositing, setDepositing] = useState(false);
  const [toEmail, setToEmail] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Styles the deposit tab's message green instead of its usual red, and
  // marks that the checkout popup actually closed — see handleDeposit's own
  // poll loop, which sets both right before auto-closing this modal.
  const [depositSuccess, setDepositSuccess] = useState(false);

  const depositAmountNumber = Number(depositAmount) || 0;
  const depositAmountValid = depositAmountNumber >= DEPOSIT_MIN_USD;

  async function handleDeposit(e: React.FormEvent) {
    e.preventDefault();
    if (!depositAmountValid) return;
    setMessage(null);
    setDepositing(true);
    // Opened synchronously, right here in the click handler, before any
    // await — a blank tab for now, pointed at the real checkout URL once we
    // have one below. Calling window.open() AFTER an awaited fetch (as this
    // used to) loses the browser's "this came directly from a user gesture"
    // trust window; every major browser then silently blocks it as a popup,
    // with no error to catch — it just never opens, while this still looked
    // like it worked. Opening blank first, synchronously, keeps that trust.
    const popup = window.open('', '_blank');
    // A blank tab sits on about:blank (plain white, nothing on it) for
    // however long the deposit request below takes — writing a minimal
    // loading placeholder in immediately avoids that "did this break?" gap
    // while the real checkout URL isn't known yet.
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
        body: JSON.stringify({ amountCents: Math.round(depositAmountNumber * 100) }),
      });
      const data = await res.json();
      if (!res.ok || !data.checkoutUrl) {
        popup?.close(); // don't leave a blank tab behind on a failed deposit
        setMessage(toErrorMessage(data.message, 'Could not start a deposit right now.'));
        setDepositing(false);
        return;
      }
      // Opened in a new tab (not window.location.href) so the dashboard stays
      // open behind it — the gateway's checkout page's own "Return to store"
      // link (an explicit click, not an auto-redirect — see
      // app/(client)/wallet/page.tsx's own comment on why that's no longer
      // automatic) brings that tab back to this app, where it self-closes.
      // Polling popup.closed, not a 'message' listener, is what actually
      // detects that: this tab and the popup are same-origin only after that
      // click, never before, so nothing here could listen for a message sent
      // any earlier than that regardless.
      if (!popup || popup.closed) {
        // Blocked even despite the synchronous open above (rare — some
        // browsers/extensions still do) — fall back to the old same-tab
        // behavior rather than leaving the user stuck with no way to pay.
        window.location.href = data.checkoutUrl;
        return;
      }
      popup.location.href = data.checkoutUrl;
      setDepositing(false);
      const POLL_MS = 1000;
      // The webhook that actually credits the balance can land a moment
      // after the popup closes, not before — a second refresh a few seconds
      // later catches a deposit that was still in flight on the first one.
      const POST_CLOSE_REFRESH_DELAY_MS = 3000;
      // How long the "Deposit successful!" message stays visible before this
      // modal closes itself — previously it just sat there showing the same
      // stale $25 deposit form forever once the user was back, with no
      // indication anything had happened.
      const AUTO_CLOSE_DELAY_MS = 2500;
      const pollId = setInterval(() => {
        if (!popup.closed) return;
        clearInterval(pollId);
        onDeposited?.();
        setDepositSuccess(true);
        setMessage('Deposit successful! Your balance has been updated.');
        setTimeout(() => onDeposited?.(), POST_CLOSE_REFRESH_DELAY_MS);
        setTimeout(() => onClose(), AUTO_CLOSE_DELAY_MS);
      }, POLL_MS);
    } catch {
      popup?.close(); // don't leave a blank tab behind on a failed deposit
      setMessage('Could not start a deposit right now.');
      setDepositing(false);
    }
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (transferring) return;
    setMessage(null);
    setTransferring(true);
    try {
      const res = await fetch('/api/wallet/transfer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ toEmail, amountCents: Math.round(Number(transferAmount) * 100) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(toErrorMessage(data.message, 'Transfer failed.'));
        return;
      }
      setMessage('Transfer sent.');
      setToEmail('');
      setTransferAmount('');
      onTransferred?.();
    } catch {
      setMessage('Transfer failed.');
    } finally {
      setTransferring(false);
    }
  }

  return (
    <Modal
      title={modalTab === 'deposit' ? 'Add Funds to Wallet' : 'Transfer Money'}
      subtitle={
        modalTab === 'deposit'
          ? 'Select your preferred payment method and amount to deposit.'
          : 'Send part of your balance to another DiceSMS account.'
      }
      onClose={onClose}
      maxWidthClassName="max-w-xl"
    >
      {showTransferTab && (
        <div className="mb-4 flex gap-4 border-b border-slate-200 text-sm dark:border-slate-700">
          <button
            onClick={() => setModalTab('deposit')}
            className={
              modalTab === 'deposit'
                ? 'border-b-2 border-indigo-600 pb-2 font-medium text-slate-900 dark:text-slate-100'
                : 'pb-2 text-slate-500 dark:text-slate-400'
            }
          >
            Deposit money
          </button>
          <button
            onClick={() => setModalTab('transfer')}
            className={
              modalTab === 'transfer'
                ? 'border-b-2 border-indigo-600 pb-2 font-medium text-slate-900 dark:text-slate-100'
                : 'pb-2 text-slate-500 dark:text-slate-400'
            }
          >
            Transfer
          </button>
        </div>
      )}

      {modalTab === 'deposit' && (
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
            <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">Payment Gateway</p>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-indigo-500 bg-indigo-50/60 p-3 ring-1 ring-indigo-500 dark:bg-indigo-500/10">
              <div className="flex items-center gap-3">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-indigo-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
                </span>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400">
                  <CreditCardIcon width={16} height={16} />
                </span>
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Crypto Checkout</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">BTC, USDT and more — currency is chosen at checkout</p>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Amount:</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">{formatPrice(Math.round(depositAmountNumber * 100))}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">Processing Fee:</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">Set by payment provider</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-1.5 dark:border-slate-700">
              <span className="font-medium text-slate-900 dark:text-slate-100">Credited to balance:</span>
              <span className="font-semibold text-indigo-600 dark:text-indigo-400">up to {formatPrice(Math.round(depositAmountNumber * 100))}</span>
            </div>
            <p className="text-xs text-slate-400 dark:text-slate-500">
              The exact amount credited may be slightly less than the amount paid — the payment provider&apos;s own processing fee is deducted before crediting your balance.
            </p>
          </div>

          {message && (
            <p className={`text-sm ${depositSuccess ? 'text-emerald-600' : 'text-rose-600'}`}>{message}</p>
          )}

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

      {modalTab === 'transfer' && (
        <form onSubmit={handleTransfer} className="space-y-3">
          <label className="block text-sm text-slate-600 dark:text-slate-400">Recipient email</label>
          <input
            type="email"
            required
            value={toEmail}
            onChange={(e) => setToEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <label className="block text-sm text-slate-600 dark:text-slate-400">Amount (USD)</label>
          <input
            type="number"
            min={0.01}
            step="0.01"
            required
            value={transferAmount}
            onChange={(e) => setTransferAmount(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <button
            type="submit"
            disabled={transferring}
            className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {transferring ? 'Transferring…' : 'Transfer money'}
          </button>
          {message && <p className="text-sm text-slate-600 dark:text-slate-400">{message}</p>}
        </form>
      )}
    </Modal>
  );
}
