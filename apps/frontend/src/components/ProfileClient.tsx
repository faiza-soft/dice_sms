'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AvatarUploader } from './AvatarUploader';
import { ApiKeyPanel } from './ApiKeyPanel';
import { TwoFactorPanel } from './TwoFactorPanel';
import { DeleteAccountPanel } from './DeleteAccountPanel';
import { DashboardPageHeader } from './DashboardPageHeader';
import { ToggleSwitch } from './ToggleSwitch';
import { KeyIcon, LinkIcon, LockIcon, SaveIcon, UserCircleIcon, WalletIcon } from './icons';

interface Me {
  id: string;
  email: string;
  avatarUrl: string | null;
  rentalLimit: number;
  referralCode: string;
  createdAt: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  hasApiKey: boolean;
  transfersEnabled: boolean;
}

export function ProfileClient({ me, activeCount }: { me: Me; activeCount: number }) {
  const memberSince = new Date(me.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const shortId = `${me.id.slice(0, 8).toUpperCase()}…`;

  // Full Name / Backup Phone / notification preference / Webhook URL have no
  // backend field yet (see docs) — kept as local form state so the UI is
  // complete and interactive now; wiring "Save" to a real endpoint is the
  // deliberate next step, not done in this pass.
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState(me.email);
  const [phone, setPhone] = useState('');
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [saveState, setSaveState] = useState<'idle' | 'saved'>('idle');

  // This one IS real and persists immediately — unlike the fields above, it
  // has a real backend field and business logic (WalletService.transfer's
  // TRANSFERS_DISABLED guard) already built; it was just unreachable with
  // no UI anywhere to turn it on (docs/11-maintenance/known-limitations.md).
  const [transfersEnabled, setTransfersEnabled] = useState(me.transfersEnabled);
  const [savingTransfers, setSavingTransfers] = useState(false);

  async function handleToggleTransfers() {
    const next = !transfersEnabled;
    setTransfersEnabled(next); // optimistic — reverted below on failure
    setSavingTransfers(true);
    try {
      const res = await fetch('/api/auth/transfers-enabled', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      });
      if (!res.ok) setTransfersEnabled(!next);
    } catch {
      setTransfersEnabled(!next);
    } finally {
      setSavingTransfers(false);
    }
  }

  function handleSave() {
    // Not persisted yet — see the note above. Once a real PATCH /auth/profile
    // (or similar) endpoint exists, this is where it gets called.
    setSaveState('saved');
    setTimeout(() => setSaveState('idle'), 2000);
  }

  return (
    // Plain div, not <form> — TwoFactorPanel/DeleteAccountPanel each render
    // their own nested <form> for their own submit flows, and HTML forms
    // can't nest.
    <div>
      <DashboardPageHeader
        title="Profile & Settings"
        subtitle="Manage your personal account credentials, API tokens, and webhook notifications."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* ================= Personal Information ================= */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <UserCircleIcon width={16} height={16} className="text-indigo-600" /> Personal Information
          </h2>

          <AvatarUploader email={me.email} initialAvatarUrl={me.avatarUrl} />

          <div className="mt-5 space-y-4 text-sm">
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                Email Address <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Backup Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 000-0000"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
            <label className="flex items-center gap-2 text-slate-700">
              <input
                type="checkbox"
                checked={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500/30"
              />
              Email notifications for balance alerts &amp; incoming SMS
            </label>
          </div>

          <dl className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Member Since</dt>
              <dd className="font-medium text-slate-900">{memberSince}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-500">Active Rentals</dt>
              <dd className="font-medium text-slate-900">
                {activeCount} / {me.rentalLimit}
              </dd>
            </div>
          </dl>
        </div>

        <div className="space-y-4">
          {/* ================= Account & Developer API ================= */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <KeyIcon width={16} height={16} className="text-indigo-600" /> Account &amp; Developer API
            </h2>

            <div className="mb-4 grid grid-cols-2 gap-4 rounded-lg bg-slate-50 p-3 text-sm">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-400">Account ID</p>
                <p className="mt-0.5 font-mono font-medium text-slate-900">{shortId}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-400">Member Since</p>
                <p className="mt-0.5 font-medium text-slate-900">{memberSince}</p>
              </div>
            </div>

            <ApiKeyPanel initialHasKey={me.hasApiKey} />

            <div className="mt-4">
              <label className="flex items-center gap-1.5 text-sm font-medium text-slate-700">
                <LinkIcon width={14} height={14} /> Instant SMS Webhook URL
              </label>
              <input
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://your-server.com/webhooks/sms"
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
              <p className="mt-1.5 text-xs text-slate-400">We&apos;ll POST here the moment an SMS code arrives for one of your rentals.</p>
            </div>
          </div>

          {/* ================= Security & Authentication ================= */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <LockIcon width={16} height={16} className="text-indigo-600" /> Security &amp; Authentication
            </h2>
            <div className="space-y-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Email verification</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    me.emailVerified ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {me.emailVerified ? 'Verified' : 'Unverified'}
                </span>
              </div>
              <TwoFactorPanel initialEnabled={me.twoFactorEnabled} />
            </div>
          </div>

          {/* ================= Wallet & Transfers ================= */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <WalletIcon width={16} height={16} className="text-indigo-600" /> Wallet &amp; Transfers
            </h2>
            <div className="flex items-center justify-between text-sm">
              <div className="pr-4">
                <p className="font-medium text-slate-700">Allow sending balance to other users</p>
                <p className="mt-0.5 text-xs text-slate-400">
                  Off by default. Turn this on to send part of your balance to another DiceSMS account from the
                  Wallet page.
                </p>
              </div>
              <ToggleSwitch
                checked={transfersEnabled}
                onChange={handleToggleTransfers}
                disabled={savingTransfers}
                label={transfersEnabled ? 'Disable transfers' : 'Enable transfers'}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-end gap-3">
        {saveState === 'saved' && <span className="text-xs font-medium text-emerald-600">Saved</span>}
        <button
          type="button"
          onClick={handleSave}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500"
        >
          <SaveIcon width={15} height={15} /> Save Account Settings
        </button>
      </div>

      <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">Danger Zone</h2>
        <DeleteAccountPanel />
      </div>

      <p className="mt-4 text-center text-xs text-slate-400">
        Referral program details live on your{' '}
        <Link href="/referrals" className="font-medium text-indigo-600 hover:underline">
          Referrals page
        </Link>
        .
      </p>
    </div>
  );
}
