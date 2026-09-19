'use client';

import { useState } from 'react';
import { AvatarUploader } from './AvatarUploader';
import { ApiKeyPanel } from './ApiKeyPanel';
import { TwoFactorPanel } from './TwoFactorPanel';
import { DashboardPageHeader } from './DashboardPageHeader';
import { WebhookPanel } from './WebhookPanel';
import { KeyIcon, LinkIcon, LockIcon, SaveIcon, UserCircleIcon } from './icons';

interface Me {
  id: string;
  email: string;
  avatarUrl: string | null;
  fullName: string | null;
  backupPhone: string | null;
  createdAt: string;
  twoFactorEnabled: boolean;
  hasApiKey: boolean;
}

interface WebhookState {
  hasWebhook: boolean;
  url: string | null;
  isActive: boolean;
}

export function ProfileClient({ me, webhook }: { me: Me; webhook: WebhookState }) {
  const memberSince = new Date(me.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
  const shortId = `${me.id.slice(0, 8).toUpperCase()}…`;

  // Full Name / Backup Phone are real and persist via PATCH /auth/profile.
  // Email itself is read-only, not editable — it's the login identifier and
  // changing it needs its own verification flow, which doesn't exist, so
  // it's shown rather than offered as something Save would silently drop.
  const [fullName, setFullName] = useState(me.fullName ?? '');
  const [phone, setPhone] = useState(me.backupPhone ?? '');
  const [saving, setSaving] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saved' | 'error'>('idle');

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
    <div>
      <DashboardPageHeader
        title="Profile & Settings"
        subtitle="Manage your personal account credentials, API tokens, and webhook notifications."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* ================= Personal Information ================= */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <UserCircleIcon width={16} height={16} className="text-indigo-600 dark:text-indigo-400" /> Personal Information
          </h2>

          <AvatarUploader email={me.email} initialAvatarUrl={me.avatarUrl} />

          <div className="mt-5 space-y-4 text-sm">
            <div>
              <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">Full Name</label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">Email Address</label>
              <input
                type="email"
                value={me.email}
                disabled
                className="w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
              />
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Your email is your login identifier and can&apos;t be changed here.</p>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700 dark:text-slate-300">Backup Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 000-0000"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
          </div>
        </div>

        <div className="space-y-4">
          {/* ================= Account & Developer API ================= */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <KeyIcon width={16} height={16} className="text-indigo-600 dark:text-indigo-400" /> Account &amp; Developer API
            </h2>

            <div className="mb-4 grid grid-cols-2 gap-4 rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800">
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-400 dark:text-slate-500">Account ID</p>
                <p className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">{shortId}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-slate-400 dark:text-slate-500">Member Since</p>
                <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{memberSince}</p>
              </div>
            </div>

            <ApiKeyPanel initialHasKey={me.hasApiKey} />

            <div className="mt-4">
              <label className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
                <LinkIcon width={14} height={14} /> Instant SMS Webhook URL
              </label>
              <div className="mt-1.5">
                <WebhookPanel initial={webhook} />
              </div>
            </div>
          </div>

          {/* ================= Security & Authentication ================= */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <LockIcon width={16} height={16} className="text-indigo-600 dark:text-indigo-400" /> Security &amp; Authentication
            </h2>
            <div className="text-sm">
              <TwoFactorPanel initialEnabled={me.twoFactorEnabled} />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-end gap-3">
        {saveState === 'saved' && <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">Saved</span>}
        {saveState === 'error' && <span className="text-xs font-medium text-rose-600 dark:text-rose-400">Could not save — try again.</span>}
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          <SaveIcon width={15} height={15} /> {saving ? 'Saving…' : 'Save Account Settings'}
        </button>
      </div>
    </div>
  );
}
