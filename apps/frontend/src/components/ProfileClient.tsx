'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AvatarUploader } from './AvatarUploader';
import { ApiKeyPanel } from './ApiKeyPanel';
import { TwoFactorPanel } from './TwoFactorPanel';
import { DeleteAccountPanel } from './DeleteAccountPanel';
import { DashboardPageHeader } from './DashboardPageHeader';
import { ToggleSwitch } from './ToggleSwitch';
import { WebhookPanel } from './WebhookPanel';
import { KeyIcon, LinkIcon, LockIcon, SaveIcon, UserCircleIcon, WalletIcon } from './icons';

interface Me {
  id: string;
  email: string;
  avatarUrl: string | null;
  fullName: string | null;
  backupPhone: string | null;
  rentalLimit: number;
  referralCode: string;
  createdAt: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  hasApiKey: boolean;
  transfersEnabled: boolean;
}

interface WebhookState {
  hasWebhook: boolean;
  url: string | null;
  isActive: boolean;
}

export function ProfileClient({ me, activeCount, webhook }: { me: Me; activeCount: number; webhook: WebhookState }) {
  const memberSince = new Date(me.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const shortId = `${me.id.slice(0, 8).toUpperCase()}…`;

  // Full Name / Backup Phone are real and persist via PATCH /auth/profile.
  // Email notifications is the one field left local-only — no backend ever
  // sends a "balance alert" or "SMS received" email today (webhook
  // delivery covers the latter for users who set one up; see WebhookPanel
  // above), so persisting this preference would just be recording a
  // no-op. Email itself is read-only, not editable — it's the login
  // identifier and changing it needs its own verification flow, which
  // doesn't exist, so it's shown rather than offered as something Save
  // would silently drop.
  const [fullName, setFullName] = useState(me.fullName ?? '');
  const [phone, setPhone] = useState(me.backupPhone ?? '');
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saved' | 'error'>('idle');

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

  // The "Unverified" badge below used to be a dead end — the only
  // verification email ever sent was the one at signup, so a user who lost
  // it had no way to ask for another.
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [resendError, setResendError] = useState<string | null>(null);

  async function handleResendVerification() {
    setResendError(null);
    setResendState('sending');
    try {
      const res = await fetch('/api/auth/verify-email/resend', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setResendError(data.message ?? 'Could not send the email — try again in a minute.');
        setResendState('idle');
        return;
      }
      setResendState('sent');
    } catch {
      setResendError('Could not send the email — try again in a minute.');
      setResendState('idle');
    }
  }

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, backupPhone: phone }),
      });
      setSaveState(res.ok ? 'saved' : 'error');
    } catch {
      setSaveState('error');
    } finally {
      setSaving(false);
      setTimeout(() => setSaveState('idle'), 2000);
    }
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
              <label className="mb-1 block font-medium text-slate-700">Full Name</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">Email Address</label>
              <input
                type="email"
                value={me.email}
                disabled
                className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500"
              />
              <p className="mt-1 text-xs text-slate-400">Your email is your login identifier and can&apos;t be changed here.</p>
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
              <div className="mt-1.5">
                <WebhookPanel initial={webhook} />
              </div>
            </div>
          </div>

          {/* ================= Security & Authentication ================= */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
              <LockIcon width={16} height={16} className="text-indigo-600" /> Security &amp; Authentication
            </h2>
            <div className="space-y-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500">Email verification</span>
                <div className="flex items-center gap-2">
                  {!me.emailVerified && (
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={resendState === 'sending' || resendState === 'sent'}
                      className="text-xs font-medium text-indigo-600 hover:underline disabled:no-underline disabled:opacity-50"
                    >
                      {resendState === 'sending' ? 'Sending…' : resendState === 'sent' ? 'Email sent' : 'Resend email'}
                    </button>
                  )}
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      me.emailVerified ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {me.emailVerified ? 'Verified' : 'Unverified'}
                  </span>
                </div>
              </div>
              {resendError && <p className="-mt-2 text-xs text-rose-600">{resendError}</p>}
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
        {saveState === 'error' && <span className="text-xs font-medium text-rose-600">Could not save — try again.</span>}
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          <SaveIcon width={15} height={15} /> {saving ? 'Saving…' : 'Save Account Settings'}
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
