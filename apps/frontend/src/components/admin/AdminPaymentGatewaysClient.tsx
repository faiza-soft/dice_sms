'use client';

import { useState } from 'react';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { Modal } from '@/components/Modal';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { formatPrice } from '@/lib/format';
import { mutate } from '@/lib/mutate';

export interface CryptomusConfig {
  isActive: boolean;
  merchantId: string;
  hasApiKey: boolean;
  verifiedAt: string | null;
}

export interface DepositReview {
  id: string;
  gatewayPaymentId: string;
  amountCents: number;
  reportedAmountCents: number | null;
  createdAt: string;
  user: { email: string };
}

const CARD = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900';
const INPUT =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500';
const LABEL = 'mb-1 block text-sm text-slate-600 dark:text-slate-400';
const PRIMARY =
  'rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50';
const SECONDARY =
  'rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800';

/** Cryptomus credentials + on/off, and the queue of deposits whose received amount couldn't be confirmed. */
export function AdminPaymentGatewaysClient({
  initialConfig,
  initialReviews,
}: {
  /** null when the backend couldn't be reached — shown as an error, never as "not configured". */
  initialConfig: CryptomusConfig | null;
  initialReviews: DepositReview[] | null;
}) {
  const [config, setConfig] = useState(initialConfig);
  const [merchantId, setMerchantId] = useState(initialConfig?.merchantId ?? '');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [reviews, setReviews] = useState(initialReviews);
  const [reviewing, setReviewing] = useState<DepositReview | null>(null);

  /** Every config endpoint answers with the fresh config. mutate() has already shown the error toast on failure. */
  async function send(
    path: string,
    method: string,
    body: unknown,
    toasts: { loading: string; success: string },
  ): Promise<boolean> {
    setBusy(true);
    try {
      const res = await mutate(
        `/api/admin/payment-gateways/cryptomus${path}`,
        { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
        toasts,
      );
      setConfig(await res.json());
      return true;
    } catch {
      return false;
    } finally {
      setBusy(false);
    }
  }

  const merchantIdChanged = merchantId.trim() !== (config?.merchantId ?? '');
  const hasChanges = (merchantIdChanged && merchantId.trim() !== '') || apiKey.trim() !== '';

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const saved = await send(
      '',
      'PUT',
      {
        ...(merchantIdChanged && merchantId.trim() && { merchantId: merchantId.trim() }),
        ...(apiKey.trim() && { apiKey: apiKey.trim() }),
      },
      { loading: 'Saving…', success: 'Saved. Now test the connection.' },
    );
    if (saved) setApiKey('');
  }

  async function handleResolve(review: DepositReview, creditCents: number | null) {
    await mutate(
      `/api/admin/payment-gateways/reviews/${review.id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(creditCents === null ? { decision: 'REJECT' } : { decision: 'CREDIT', creditCents }),
      },
      { loading: 'Saving…', success: creditCents === null ? 'Closed without crediting.' : 'Balance credited.' },
    );
    setReviews((prev) => prev?.filter((r) => r.id !== review.id) ?? null);
    setReviewing(null);
  }

  return (
    <div>
      <DashboardPageHeader
        title="Payment Gateways"
        subtitle="Cryptomus is the only way customers can add funds."
      />

      <div className="space-y-6">
        {config === null ? (
          <div className={CARD}>
            <p className="text-sm text-rose-600">Could not load the Cryptomus settings. Refresh the page to try again.</p>
          </div>
        ) : (
          <div className={CARD}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Cryptomus</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {config.isActive
                    ? 'On — customers can add funds.'
                    : 'Off — Add Funds tells customers that deposits are temporarily unavailable.'}
                </p>
              </div>
              <ToggleSwitch
                checked={config.isActive}
                disabled={busy || (!config.isActive && !config.verifiedAt)}
                label={config.isActive ? 'Turn Cryptomus off' : 'Turn Cryptomus on'}
                onChange={() =>
                  send(
                    '/active',
                    'PATCH',
                    { isActive: !config.isActive },
                    { loading: 'Saving…', success: config.isActive ? 'Cryptomus is off.' : 'Cryptomus is on.' },
                  )
                }
              />
            </div>

            <form onSubmit={handleSave} autoComplete="off" className="mt-5 max-w-lg space-y-4">
              <div>
                <label htmlFor="cryptomus-merchant" className={LABEL}>
                  Merchant ID
                </label>
                <input
                  id="cryptomus-merchant"
                  value={merchantId}
                  onChange={(e) => setMerchantId(e.target.value)}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  className={`${INPUT} font-mono`}
                />
              </div>
              <div>
                <label htmlFor="cryptomus-key" className={LABEL}>
                  Payment API key
                </label>
                <input
                  id="cryptomus-key"
                  type="password"
                  autoComplete="new-password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={config.hasApiKey ? 'Saved — enter a new key to replace it' : 'Paste your payment API key'}
                  className={`${INPUT} font-mono`}
                />
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  Use the payment key, not the payout key. It is stored encrypted and never shown again. Cryptomus gives you
                  both values in your merchant settings once it has approved your site.
                </p>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Saving new details turns Cryptomus off until they pass a connection test.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <button type="submit" disabled={busy || !hasChanges} className={PRIMARY}>
                  Save
                </button>
                <button
                  type="button"
                  disabled={busy || hasChanges || !config.hasApiKey || !config.merchantId}
                  onClick={() =>
                    send('/test', 'POST', {}, { loading: 'Testing…', success: 'Connected to Cryptomus.' })
                  }
                  className={SECONDARY}
                >
                  Test connection
                </button>
                <span
                  className={`text-sm ${config.verifiedAt ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}
                >
                  {config.verifiedAt ? `Connected — tested ${new Date(config.verifiedAt).toLocaleString()}` : 'Not tested yet'}
                </span>
              </div>
            </form>
          </div>
        )}

        <div className={CARD}>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Deposits to review</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Customers are normally credited what reaches your Cryptomus balance. Payments land here when that amount could
            not be confirmed automatically.
          </p>
          {reviews === null ? (
            <p className="mt-4 text-sm text-rose-600">Could not load this list. Refresh the page to try again.</p>
          ) : reviews.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400 dark:text-slate-500">Nothing to review.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-400 dark:text-slate-500">
                  <tr>
                    <th className="pb-2 font-medium">Customer</th>
                    <th className="pb-2 font-medium">Requested</th>
                    <th className="pb-2 font-medium">Sent (before fee)</th>
                    <th className="pb-2 font-medium">Date</th>
                    <th className="pb-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {reviews.map((r) => (
                    <tr key={r.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-2.5 text-slate-900 dark:text-slate-100">{r.user.email}</td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-400">{formatPrice(r.amountCents)}</td>
                      <td className="py-2.5 font-medium text-slate-900 dark:text-slate-100">
                        {r.reportedAmountCents === null ? 'Unknown' : formatPrice(r.reportedAmountCents)}
                      </td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-400" suppressHydrationWarning>
                        {new Date(r.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setReviewing(r)}
                          className="text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {reviewing && (
        <ReviewModal review={reviewing} onClose={() => setReviewing(null)} onResolve={handleResolve} />
      )}
    </div>
  );
}

function ReviewModal({
  review,
  onClose,
  onResolve,
}: {
  review: DepositReview;
  onClose: () => void;
  /** creditCents null means "close without crediting". */
  onResolve: (review: DepositReview, creditCents: number | null) => Promise<void>;
}) {
  const [amount, setAmount] = useState(
    review.reportedAmountCents ? (review.reportedAmountCents / 100).toFixed(2) : '',
  );
  const [saving, setSaving] = useState(false);
  const cents = Math.round(Number(amount) * 100);

  async function resolve(creditCents: number | null) {
    setSaving(true);
    try {
      await onResolve(review, creditCents);
    } catch {
      setSaving(false); // mutate() already showed why; keep the modal open
    }
  }

  return (
    <Modal title="Review deposit" subtitle={review.user.email} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          resolve(cents);
        }}
        className="space-y-4"
      >
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Requested {formatPrice(review.amountCents)}, customer sent{' '}
          {review.reportedAmountCents === null ? 'an unknown amount' : formatPrice(review.reportedAmountCents)}. Check the
          payment in your Cryptomus account before crediting.
        </p>
        <p className="break-all font-mono text-xs text-slate-500 dark:text-slate-400">Order {review.gatewayPaymentId}</p>
        <div>
          <label htmlFor="review-amount" className={LABEL}>
            Amount to credit (USD)
          </label>
          <input
            id="review-amount"
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={INPUT}
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" disabled={saving} onClick={() => resolve(null)} className={SECONDARY}>
            Close without crediting
          </button>
          <button type="submit" disabled={saving || !(cents > 0)} className={PRIMARY}>
            {cents > 0 ? `Credit ${formatPrice(cents)}` : 'Credit'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
