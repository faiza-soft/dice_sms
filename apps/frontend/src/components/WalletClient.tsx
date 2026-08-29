'use client';

import { useEffect, useState } from 'react';
import { Modal } from './Modal';
import { StatCard } from './StatCard';
import { RecentActivity } from './dashboard/RecentActivity';
import { ArrowDownCircleIcon, ArrowUpCircleIcon, BoltIcon, PlusIcon, WalletIcon } from './icons';
import { formatPrice } from '@/lib/format';
import type { WalletData } from '@/lib/dashboardFormat';
import { useWalletPolling, useWalletStore } from '@/stores/walletStore';

const DEPOSIT_MIN_USD = 5;
const PRESET_AMOUNTS = [10, 25, 50, 100, 250];

/**
 * The only two gateways NOWPaymentsGateway actually supports right now (see
 * CreateDepositDto.DEPOSIT_CURRENCIES on the backend) — Card/PayPal have no
 * processor integration behind them at all, so they're listed but disabled
 * rather than pretending they work.
 */
const PAYMENT_METHODS = [
  {
    id: 'usdttrc20' as const,
    name: 'Tether USDT (TRC-20)',
    description: 'Automated network confirmation (1 block)',
    badge: '0% Fee • Instant',
    available: true,
  },
  {
    id: 'btc' as const,
    name: 'Bitcoin (BTC)',
    description: 'Standard on-chain cryptocurrency transfer',
    badge: '0% Fee',
    available: true,
  },
  {
    id: 'card' as const,
    name: 'Visa / Mastercard / Apple Pay',
    description: 'Stripe 3D-Secure protected checkout',
    badge: 'Coming Soon',
    available: false,
  },
  {
    id: 'paypal' as const,
    name: 'PayPal',
    description: 'Direct PayPal wallet or linked card balance',
    badge: 'Coming Soon',
    available: false,
  },
];

type DepositCurrency = 'usdttrc20' | 'btc';

export function WalletClient({ initialWallet }: { initialWallet: WalletData | null }) {
  const balanceCents = useWalletStore((s) => s.balanceCents);
  useWalletPolling();

  const [totalDepositedCents, setTotalDepositedCents] = useState(initialWallet?.totalDepositedCents ?? 0);
  const [totalSpentCents, setTotalSpentCents] = useState(initialWallet?.totalSpentCents ?? 0);

  useEffect(() => {
    if (initialWallet) useWalletStore.getState().hydrate(initialWallet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Re-pulls balance + the aggregate stat-card numbers — called after a deposit completes or a transfer is sent. */
  async function refreshSummary() {
    const res = await fetch('/api/wallet', { cache: 'no-store' });
    if (!res.ok) return;
    const data: WalletData = await res.json();
    useWalletStore.getState().hydrate(data);
    setTotalDepositedCents(data.totalDepositedCents);
    setTotalSpentCents(data.totalSpentCents);
  }

  const [addFundsOpen, setAddFundsOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'deposit' | 'transfer'>('deposit');
  const [depositAmount, setDepositAmount] = useState('25');
  const [payCurrency, setPayCurrency] = useState<DepositCurrency>('usdttrc20');
  const [depositing, setDepositing] = useState(false);
  const [payAddress, setPayAddress] = useState<string | null>(null);
  const [toEmail, setToEmail] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [message, setMessage] = useState<string | null>(null);

  function openAddFunds() {
    setModalTab('deposit');
    setDepositAmount('25');
    setPayCurrency('usdttrc20');
    setMessage(null);
    setPayAddress(null);
    setAddFundsOpen(true);
  }

  const depositAmountNumber = Number(depositAmount) || 0;
  const depositAmountValid = depositAmountNumber >= DEPOSIT_MIN_USD;

  async function handleDeposit(e: React.FormEvent) {
    e.preventDefault();
    if (!depositAmountValid) return;
    setMessage(null);
    setPayAddress(null);
    setDepositing(true);
    try {
      const res = await fetch('/api/wallet/deposit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amountCents: Math.round(depositAmountNumber * 100), payCurrency }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.message ?? 'Could not start a deposit right now.');
        return;
      }
      setPayAddress(`Send ${data.payAmount} ${data.payCurrency} to: ${data.payAddress}`);
    } finally {
      setDepositing(false);
    }
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const res = await fetch('/api/wallet/transfer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ toEmail, amountCents: Math.round(Number(transferAmount) * 100) }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.message ?? 'Transfer failed.');
      return;
    }
    setMessage('Transfer sent.');
    setToEmail('');
    setTransferAmount('');
    refreshSummary();
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Wallet</h1>
          <p className="mt-0.5 text-sm text-slate-500">Manage your balance, deposits, and transfers.</p>
        </div>
        <button
          onClick={openAddFunds}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          <PlusIcon width={16} height={16} /> Add Funds
        </button>
      </div>

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Available Balance"
          value={balanceCents !== null ? formatPrice(balanceCents) : '—'}
          subtext="Ready for immediate rentals"
          subtextTone="positive"
          icon={<WalletIcon />}
        />
        <StatCard
          label="Total Deposited"
          value={formatPrice(totalDepositedCents)}
          subtext="All-time incoming funding"
          icon={<ArrowDownCircleIcon />}
        />
        <StatCard
          label="Total Spent"
          value={formatPrice(totalSpentCents)}
          subtext="Across verified rentals"
          icon={<ArrowUpCircleIcon />}
        />
      </div>

      {/* Full history lives on its own page — see /payments — this is just a preview. */}
      <RecentActivity initialWallet={initialWallet} />

      {addFundsOpen && (
        <Modal
          title={modalTab === 'deposit' ? 'Add Funds to Wallet' : 'Transfer Money'}
          subtitle={
            modalTab === 'deposit'
              ? 'Select your preferred payment method and amount to deposit.'
              : 'Send part of your balance to another DiceSMS account.'
          }
          onClose={() => setAddFundsOpen(false)}
          maxWidthClassName="max-w-xl"
        >
          <div className="mb-4 flex gap-4 border-b border-slate-200 text-sm">
            <button
              onClick={() => setModalTab('deposit')}
              className={
                modalTab === 'deposit'
                  ? 'border-b-2 border-indigo-600 pb-2 font-medium text-slate-900'
                  : 'pb-2 text-slate-500'
              }
            >
              Deposit money
            </button>
            <button
              onClick={() => setModalTab('transfer')}
              className={
                modalTab === 'transfer'
                  ? 'border-b-2 border-indigo-600 pb-2 font-medium text-slate-900'
                  : 'pb-2 text-slate-500'
              }
            >
              Transfer
            </button>
          </div>

          {modalTab === 'deposit' && (
            <form onSubmit={handleDeposit} className="space-y-5">
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">Select Deposit Amount (USD)</p>
                <div className="grid grid-cols-5 gap-2">
                  {PRESET_AMOUNTS.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setDepositAmount(String(amount))}
                      className={`rounded-lg border px-2 py-2 text-sm font-medium transition-colors ${
                        depositAmountNumber === amount
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      ${amount}
                    </button>
                  ))}
                </div>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                    $
                  </span>
                  <input
                    type="number"
                    min={DEPOSIT_MIN_USD}
                    step="0.01"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    placeholder={`Or enter custom amount (Min $${DEPOSIT_MIN_USD})`}
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-6 pr-3 text-sm text-slate-900 placeholder:text-slate-400"
                  />
                </div>
                {!depositAmountValid && depositAmount !== '' && (
                  <p className="mt-1 text-xs text-rose-600">Minimum deposit is ${DEPOSIT_MIN_USD}.</p>
                )}
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-slate-700">Select Payment Gateway</p>
                <div className="space-y-2">
                  {PAYMENT_METHODS.map((method) => {
                    const selected = method.available && payCurrency === method.id;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        disabled={!method.available}
                        // Only the two `available: true` entries ('usdttrc20'/'btc') ever reach
                        // here — the id union is wider because it's shared with the disabled
                        // card/paypal placeholder entries in the same array.
                        onClick={() => method.available && setPayCurrency(method.id as DepositCurrency)}
                        className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                          selected
                            ? 'border-indigo-600 bg-indigo-50'
                            : method.available
                              ? 'border-slate-200 hover:bg-slate-50'
                              : 'cursor-not-allowed border-slate-100 opacity-60'
                        }`}
                      >
                        <span
                          className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                            selected ? 'border-indigo-600' : 'border-slate-300'
                          }`}
                        >
                          {selected && <span className="h-2 w-2 rounded-full bg-indigo-600" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-slate-900">{method.name}</span>
                          <span className="block text-xs text-slate-500">{method.description}</span>
                        </span>
                        <span
                          className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            method.available ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {method.badge}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Amount:</span>
                  <span className="font-medium text-slate-900">{formatPrice(Math.round(depositAmountNumber * 100))}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Processing Fee:</span>
                  <span className="font-medium text-emerald-600">$0.00 (Free)</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1.5">
                  <span className="font-medium text-slate-900">You will receive:</span>
                  <span className="font-semibold text-indigo-600">
                    {formatPrice(Math.round(depositAmountNumber * 100))}
                  </span>
                </div>
              </div>

              {message && <p className="text-sm text-rose-600">{message}</p>}
              {payAddress && (
                <p className="break-all rounded-lg bg-indigo-50 p-3 text-sm text-indigo-700">{payAddress}</p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAddFundsOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!depositAmountValid || depositing}
                  className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <BoltIcon width={14} height={14} />
                  {depositing ? 'Starting…' : `Deposit $${depositAmountNumber.toFixed(2)}`}
                </button>
              </div>
            </form>
          )}

          {modalTab === 'transfer' && (
            <form onSubmit={handleTransfer} className="space-y-3">
              <label className="block text-sm text-slate-600">Recipient email</label>
              <input
                type="email"
                required
                value={toEmail}
                onChange={(e) => setToEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
              />
              <label className="block text-sm text-slate-600">Amount (USD)</label>
              <input
                type="number"
                min={0.01}
                step="0.01"
                required
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
              />
              <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500">
                Transfer money
              </button>
              {message && <p className="text-sm text-slate-600">{message}</p>}
            </form>
          )}
        </Modal>
      )}
    </div>
  );
}
