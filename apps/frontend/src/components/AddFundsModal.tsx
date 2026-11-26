'use client';

import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { BoltIcon, CheckIcon, CopyIcon, CreditCardIcon } from './icons';
import { formatPrice } from '@/lib/format';
import { toErrorMessage } from '@/lib/errorMessage';

const DEPOSIT_MIN_USD = 5;
const PRESET_AMOUNTS = [10, 25, 50, 100, 250];

interface ManualNetwork {
  id: string;
  coin: string;
  network: string;
  address: string;
  qrImageUrl: string | null;
}

/** Deposit-only modal — used from Wallet's and Payments' "Add Funds" entry points alike (transfer-money was removed from here; see WalletClient's standalone Transfer flow if that's reintroduced). */
export function AddFundsModal({
  onClose,
  onDeposited,
}: {
  onClose: () => void;
  /** Called once a deposit has actually started (address/amount returned) — lets the caller refresh its summary. */
  onDeposited?: () => void;
}) {
  const [depositAmount, setDepositAmount] = useState('25');
  const [depositing, setDepositing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Styles the deposit tab's message green instead of its usual red, and
  // marks that the checkout popup actually closed — see handleDeposit's own
  // poll loop, which sets both right before auto-closing this modal.
  const [depositSuccess, setDepositSuccess] = useState(false);

  // null while loading — the automatic flow's own form (below) is the
  // default render during that brief window, same as before this existed,
  // so a slow/failed deposit-options fetch never blocks the common case.
  const [depositMode, setDepositMode] = useState<'automatic' | 'manual' | null>(null);
  const [manualNetworks, setManualNetworks] = useState<ManualNetwork[]>([]);
  // Two-step pick, matching the Binance-style flow: a coin first, then one
  // of that coin's networks — rather than one combined list of cards.
  const [selectedCoin, setSelectedCoin] = useState('');
  const [selectedNetworkId, setSelectedNetworkId] = useState('');
  const [networkConfirmed, setNetworkConfirmed] = useState(false);
  const [txId, setTxId] = useState('');
  const [proofImageUrl, setProofImageUrl] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [manualSubmitted, setManualSubmitted] = useState(false);
  const [addressCopied, setAddressCopied] = useState(false);

  const coinOptions = Array.from(new Set(manualNetworks.map((n) => n.coin)));
  const networksForCoin = manualNetworks.filter((n) => n.coin === selectedCoin);
  const selectedNetwork = manualNetworks.find((n) => n.id === selectedNetworkId) ?? null;

  useEffect(() => {
    let cancelled = false;
    fetch('/api/wallet/deposit-options', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        // A failed/empty response (logged out, 500, network blip) still has
        // to resolve to something — defaulting to automatic keeps the
        // deposit form usable instead of leaving the loading spinner (see
        // the render below) showing forever.
        setDepositMode(data?.mode === 'manual' ? 'manual' : 'automatic');
        if (Array.isArray(data?.networks)) setManualNetworks(data.networks);
      })
      .catch(() => {
        if (!cancelled) setDepositMode('automatic');
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

  function handleCopyAddress(address: string) {
    navigator.clipboard
      ?.writeText(address)
      .then(() => {
        setAddressCopied(true);
        setTimeout(() => setAddressCopied(false), 1500);
      })
      .catch(() => {});
  }

  async function handleProofUpload(file: File) {
    setUploadingProof(true);
    setMessage(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/wallet/manual-deposits/upload-proof', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) {
        setMessage(toErrorMessage(data.message, 'Could not upload that image.'));
        return;
      }
      setProofImageUrl(data.url);
    } catch {
      setMessage('Could not reach the server. Please try again.');
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedNetwork || !depositAmountValid || !txId || !proofImageUrl) return;
    setMessage(null);
    setManualSubmitting(true);
    try {
      const res = await fetch('/api/wallet/manual-deposits', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          networkId: selectedNetwork.id,
          claimedAmountCents: Math.round(depositAmountNumber * 100),
          txId,
          proofImageUrl,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(toErrorMessage(data.message, 'Could not submit this deposit request.'));
        return;
      }
      setManualSubmitted(true);
      onDeposited?.();
    } catch {
      setMessage('Could not reach the server. Please try again.');
    } finally {
      setManualSubmitting(false);
    }
  }

  return (
    <Modal
      title="Add Funds to Wallet"
      subtitle="Select your preferred payment method and amount to deposit."
      onClose={onClose}
      maxWidthClassName="max-w-xl"
    >
      {depositMode === null && (
        <div className="flex items-center justify-center py-12">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600 dark:border-slate-700 dark:border-t-indigo-500" />
        </div>
      )}

      {depositMode === 'manual' && (
        <ManualDepositFlow
          coinOptions={coinOptions}
          networksForCoin={networksForCoin}
          selectedCoin={selectedCoin}
          onSelectCoin={(c) => {
            setSelectedCoin(c);
            setSelectedNetworkId('');
          }}
          selectedNetworkId={selectedNetworkId}
          onSelectNetworkId={setSelectedNetworkId}
          selectedNetwork={selectedNetwork}
          networkConfirmed={networkConfirmed}
          onConfirmNetwork={() => setNetworkConfirmed(true)}
          onBack={() => setNetworkConfirmed(false)}
          depositAmount={depositAmount}
          setDepositAmount={setDepositAmount}
          depositAmountNumber={depositAmountNumber}
          depositAmountValid={depositAmountValid}
          txId={txId}
          setTxId={setTxId}
          proofImageUrl={proofImageUrl}
          uploadingProof={uploadingProof}
          onUploadProof={handleProofUpload}
          addressCopied={addressCopied}
          onCopyAddress={handleCopyAddress}
          submitting={manualSubmitting}
          submitted={manualSubmitted}
          message={message}
          onSubmit={handleManualSubmit}
          onClose={onClose}
        />
      )}

      {depositMode === 'automatic' && (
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

    </Modal>
  );
}

/**
 * Manual-mode deposit flow (SiteSetting.depositMode === 'manual') — a
 * Binance-style address card per admin-configured network, picked first;
 * then that network's QR/address plus the amount the customer is claiming
 * to have sent. Submitting only ever creates a PENDING request (see
 * ManualDepositsService.create) — there's no checkout popup to wait for
 * here, so success just means "an admin will review this", not "paid".
 */
function ManualDepositFlow({
  coinOptions,
  networksForCoin,
  selectedCoin,
  onSelectCoin,
  selectedNetworkId,
  onSelectNetworkId,
  selectedNetwork,
  networkConfirmed,
  onConfirmNetwork,
  onBack,
  depositAmount,
  setDepositAmount,
  depositAmountNumber,
  depositAmountValid,
  txId,
  setTxId,
  proofImageUrl,
  uploadingProof,
  onUploadProof,
  addressCopied,
  onCopyAddress,
  submitting,
  submitted,
  message,
  onSubmit,
  onClose,
}: {
  coinOptions: string[];
  networksForCoin: ManualNetwork[];
  selectedCoin: string;
  onSelectCoin: (coin: string) => void;
  selectedNetworkId: string;
  onSelectNetworkId: (id: string) => void;
  selectedNetwork: ManualNetwork | null;
  networkConfirmed: boolean;
  onConfirmNetwork: () => void;
  onBack: () => void;
  depositAmount: string;
  setDepositAmount: (v: string) => void;
  depositAmountNumber: number;
  depositAmountValid: boolean;
  txId: string;
  setTxId: (v: string) => void;
  proofImageUrl: string;
  uploadingProof: boolean;
  onUploadProof: (file: File) => void;
  addressCopied: boolean;
  onCopyAddress: (address: string) => void;
  submitting: boolean;
  submitted: boolean;
  message: string | null;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  if (submitted) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-sm font-medium text-emerald-600 dark:text-emerald-400">
          Request submitted — your balance will be credited once an admin confirms it.
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Usually reviewed within 30 minutes. It may take a little longer during busy hours.
        </p>
        <button
          onClick={onClose}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          Close
        </button>
      </div>
    );
  }

  // Step 1 + 2: pick a coin, then one of its networks, from plain selects.
  if (!networkConfirmed || !selectedNetwork) {
    return (
      <div className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Coin</label>
          <select
            value={selectedCoin}
            onChange={(e) => onSelectCoin(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="">Select a coin…</option>
            {coinOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        {selectedCoin && (
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Network</label>
            <select
              value={selectedNetworkId}
              onChange={(e) => onSelectNetworkId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="">Select a network…</option>
              {networksForCoin.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.network}
                </option>
              ))}
            </select>
          </div>
        )}

        {coinOptions.length === 0 && (
          <p className="py-6 text-center text-sm text-slate-400 dark:text-slate-500">
            No deposit address is available right now — please contact support.
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectedNetworkId}
            onClick={onConfirmNetwork}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            Continue to Payment
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="text-sm text-indigo-600 hover:underline dark:text-indigo-400"
      >
        ← Choose a different network
      </button>

      <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
        {selectedNetwork.qrImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={selectedNetwork.qrImageUrl} alt={`${selectedNetwork.coin} deposit QR code`} width={176} height={176} className="rounded-lg border border-slate-200 dark:border-slate-700" />
        )}
        <div className="w-full space-y-1 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Network</span>
            <span className="text-right font-medium text-slate-900 dark:text-slate-100">
              {selectedNetwork.coin} <span className="text-slate-400 dark:text-slate-500">({selectedNetwork.network})</span>
            </span>
          </div>
          <div>
            <p className="text-slate-500 dark:text-slate-400">Address</p>
            <div className="flex items-center gap-2 rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
              <p className="min-w-0 flex-1 break-all font-mono text-xs text-slate-900 dark:text-slate-100">
                {selectedNetwork.address}
              </p>
              <button
                type="button"
                onClick={() => onCopyAddress(selectedNetwork.address)}
                title={addressCopied ? 'Copied!' : 'Copy address'}
                aria-label={addressCopied ? 'Copied!' : 'Copy address'}
                className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200"
              >
                {addressCopied ? <CheckIcon width={14} height={14} /> : <CopyIcon width={14} height={14} />}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Amount sent (USD)</label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400 dark:text-slate-500">$</span>
          <input
            type="number"
            min={DEPOSIT_MIN_USD}
            step="0.01"
            value={depositAmount}
            onChange={(e) => setDepositAmount(e.target.value)}
            placeholder={`Min $${DEPOSIT_MIN_USD}`}
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-6 pr-3 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>
        {!depositAmountValid && depositAmount !== '' && (
          <p className="mt-1 text-xs text-rose-600">Minimum deposit is ${DEPOSIT_MIN_USD}.</p>
        )}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Transaction ID (TxID)</label>
        <input
          value={txId}
          onChange={(e) => setTxId(e.target.value)}
          required
          maxLength={200}
          placeholder="The transaction hash/ID from your payment"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
        />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">Payment screenshot</label>
        <div className="flex items-center gap-3">
          {proofImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={proofImageUrl} alt="" width={48} height={48} className="rounded border border-slate-200 object-cover dark:border-slate-700" />
          )}
          <input
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onUploadProof(file);
            }}
            className="text-sm text-slate-600 dark:text-slate-400"
          />
        </div>
        {uploadingProof && <p className="mt-1 text-xs text-slate-400">Uploading…</p>}
      </div>

      <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
        Send the exact amount to the address above first, then submit this form. Your balance is credited only after
        an admin reviews and approves the request — this is not instant.
      </p>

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
          disabled={!depositAmountValid || !txId || !proofImageUrl || uploadingProof || submitting}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          <BoltIcon width={14} height={14} />
          {submitting ? 'Submitting…' : `I've Sent $${depositAmountNumber.toFixed(2)}`}
        </button>
      </div>
    </form>
  );
}
