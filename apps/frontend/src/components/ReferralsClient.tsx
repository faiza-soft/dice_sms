'use client';

import { useEffect, useState } from 'react';
import { CopyIcon, TrendingUpIcon, UsersIcon, WalletIcon } from './icons';
import { formatPrice } from '@/lib/format';

export interface ReferralsMe {
  referralCode: string;
  referredCount: number;
  totalReferralEarningsCents: number;
}

const TERMS = [
  { label: 'Commission', value: '5%', body: 'On every successful SMS your referred users pay for.' },
  { label: 'Cap per referral', value: '$1,000', body: 'Maximum lifetime commission from a single referred user.' },
  { label: 'Attribution window', value: '40 days', body: 'Time after signup during which a referral still counts.' },
];

export function ReferralsClient({ initialMe: me }: { initialMe: ReferralsMe | null }) {
  const [origin, setOrigin] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const link = me ? `${origin}/signup?ref=${me.referralCode}` : '';

  function handleCopy() {
    if (!link) return;
    navigator.clipboard?.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-slate-900">Your referral link</h2>
        <p className="mt-1 text-xs text-slate-500">Share this link — anyone who signs up through it is credited to you.</p>
        <div className="mt-3 flex items-center gap-2">
          <input
            readOnly
            value={link || '—'}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700"
          />
          <button
            onClick={handleCopy}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <CopyIcon width={14} height={14} /> {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <p className="text-sm text-slate-500">People referred</p>
            <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
              <UsersIcon />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-slate-900">{me?.referredCount ?? '—'}</p>
          <p className="mt-1 text-xs text-slate-400">Signed up with your link</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm">
          <div className="flex items-start justify-between">
            <p className="text-sm text-emerald-700">Total earned</p>
            <span className="rounded-lg bg-white p-2 text-emerald-600">
              <WalletIcon />
            </span>
          </div>
          <p className="mt-3 text-3xl font-bold text-emerald-700">
            {me ? formatPrice(me.totalReferralEarningsCents) : '—'}
          </p>
          <p className="mt-1 text-xs text-emerald-600">Credited to your balance automatically</p>
        </div>
        {TERMS.map((t) => (
          <div key={t.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between">
              <p className="text-sm text-slate-500">{t.label}</p>
              <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600">
                <TrendingUpIcon />
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold text-slate-900">{t.value}</p>
            <p className="mt-1 text-xs text-slate-400">{t.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
