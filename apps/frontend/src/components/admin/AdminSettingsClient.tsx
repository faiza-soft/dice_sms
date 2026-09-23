'use client';

import { useState } from 'react';
import { AdminEmptyState } from './AdminEmptyState';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { BellIcon, ShieldIcon } from '@/components/icons';
import { useCurrentRole } from '@/hooks/useCurrentRole';
import { mutate } from '@/lib/mutate';

interface Admin {
  id: string;
  email: string;
  createdAt: string;
}

interface Settings {
  siteName: string;
  supportEmail: string;
  shortTermResendSurchargePercent: number;
  admins: Admin[];
}

const SECTIONS = [
  { key: 'general', label: 'General' },
  { key: 'admins', label: 'Admin Team' },
  { key: 'notifications', label: 'Notifications' },
  { key: 'security', label: 'Security' },
];

/**
 * Vertical section nav + content panel — the standard settings-page layout
 * (GitHub/Stripe/Vercel etc.), not the horizontal status-tab pills every
 * list page uses — so new sections can be added to the nav instead of
 * growing one long stacked-card page, and the content panel actually uses
 * the available width instead of floating as a narrow centered island.
 * Notifications/Security are real upcoming areas (system email delivery,
 * rate limits, admin 2FA) but aren't built yet, so they show AdminEmptyState
 * like /admin/fraud does, rather than a form with fields that don't
 * actually save anywhere.
 */
export function AdminSettingsClient({
  initialSettings,
  currentAdminId,
}: {
  initialSettings: Settings;
  currentAdminId: string | null;
}) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';
  const [section, setSection] = useState('general');

  const [siteName, setSiteName] = useState(initialSettings.siteName);
  const [supportEmail, setSupportEmail] = useState(initialSettings.supportEmail);
  const [resendSurchargePercent, setResendSurchargePercent] = useState(
    String(initialSettings.shortTermResendSurchargePercent),
  );
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [generalStatus, setGeneralStatus] = useState<string | null>(null);

  const [admins, setAdmins] = useState(initialSettings.admins);
  const [grantEmail, setGrantEmail] = useState('');
  const [granting, setGranting] = useState(false);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<Admin | null>(null);

  async function handleSaveGeneral(e: React.FormEvent) {
    e.preventDefault();
    setSavingGeneral(true);
    setGeneralStatus(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteName,
          supportEmail,
          shortTermResendSurchargePercent: Number(resendSurchargePercent),
        }),
      });
      const data = await res.json().catch(() => ({}));
      setGeneralStatus(res.ok ? 'Saved.' : (data.message ?? 'Could not save.'));
    } catch {
      setGeneralStatus('Could not reach the server. Please try again.');
    } finally {
      setSavingGeneral(false);
    }
  }

  async function handleGrant(e: React.FormEvent) {
    e.preventDefault();
    setAdminError(null);
    setGranting(true);
    try {
      const res = await mutate(
        '/api/admin/settings/admins',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: grantEmail }),
        },
        { loading: 'Granting admin access…', success: 'Admin access granted.' },
      );
      const data = await res.json();
      setAdmins((prev) => [...prev, data]);
      setGrantEmail('');
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Could not grant admin access.');
    } finally {
      setGranting(false);
    }
  }

  async function handleRevoke(id: string) {
    setConfirmRevoke(null);
    setAdminError(null);
    try {
      const res = await mutate(
        `/api/admin/settings/admins/${id}`,
        { method: 'DELETE' },
        { loading: 'Removing admin access…', success: 'Admin access removed.' },
      );
      setAdmins(await res.json());
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Could not remove admin access.');
    }
  }

  return (
    <div className="flex items-start gap-6">
      <nav className="w-52 shrink-0 space-y-1">
        {SECTIONS.map((s) => (
          <button
            key={s.key}
            onClick={() => setSection(s.key)}
            className={`w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
              section === s.key
                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-400'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100'
            }`}
          >
            {s.label}
          </button>
        ))}
      </nav>

      <div className="max-w-xl flex-1">
        {section === 'general' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">General</h2>
            <form onSubmit={handleSaveGeneral} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Site name</label>
                <input
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  maxLength={100}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Support email / contact</label>
                <input
                  value={supportEmail}
                  onChange={(e) => setSupportEmail(e.target.value)}
                  maxLength={200}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">
                  Short-term &quot;get another code&quot; surcharge (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  step={1}
                  value={resendSurchargePercent}
                  onChange={(e) => setResendSurchargePercent(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  Extra percentage charged when a customer requests another code on an active short-term rental (multiple-SMS services only) — e.g. 60 means 160% of that rental&apos;s price. Long-term rentals always renew at their plain daily price, unaffected by this.
                </p>
              </div>
              {generalStatus && <p className="text-sm text-slate-600 dark:text-slate-400">{generalStatus}</p>}
              {canMutate ? (
                <button
                  type="submit"
                  disabled={savingGeneral}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {savingGeneral ? 'Saving…' : 'Save'}
                </button>
              ) : (
                <p className="text-xs text-slate-400 dark:text-slate-500">View only</p>
              )}
            </form>
          </div>
        )}

        {section === 'admins' && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Admin team</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Anyone granted here gets full admin access — same as every other admin (no per-admin permission levels).
            </p>

            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {admins.map((admin) => (
                <div key={admin.id} className="flex items-center justify-between py-2.5 text-sm">
                  <span className="text-slate-900 dark:text-slate-100">{admin.email}</span>
                  {canMutate && (
                    <button
                      onClick={() => setConfirmRevoke(admin)}
                      disabled={admin.id === currentAdminId}
                      className="text-xs font-medium text-slate-400 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-500 dark:hover:text-rose-400"
                      title={admin.id === currentAdminId ? "You can't remove your own admin access" : undefined}
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
              {admins.length === 0 && <p className="py-3 text-sm text-slate-400 dark:text-slate-500">No admins yet.</p>}
            </div>

            {canMutate && (
              <form onSubmit={handleGrant} className="mt-4 flex items-center gap-2">
                <input
                  type="email"
                  required
                  value={grantEmail}
                  onChange={(e) => setGrantEmail(e.target.value)}
                  placeholder="existing-user@example.com"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={granting}
                  className="shrink-0 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {granting ? 'Granting…' : 'Grant admin'}
                </button>
              </form>
            )}
            {adminError && <p className="mt-2 text-sm text-rose-600">{adminError}</p>}
            <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
              They must already have a DiceSMS account — this promotes an existing user, it doesn&apos;t send an invite email.
            </p>
          </div>
        )}

        {section === 'notifications' && (
          <AdminEmptyState
            icon={BellIcon}
            title="Notification Settings"
            body="System email delivery and alert thresholds will live here. Right now email falls back to server-log output whenever GMAIL_USER/GMAIL_APP_PASSWORD aren't configured — this section will make that a real, editable setting instead of an env var."
          />
        )}

        {section === 'security' && (
          <AdminEmptyState
            icon={ShieldIcon}
            title="Security Settings"
            body="Rate limits, admin 2FA requirements, and API key policy will live here. The platform's request rate limit (120/min per IP) is currently a fixed value in code — this section will make it a real, editable setting."
          />
        )}
      </div>

      {confirmRevoke && (
        <ConfirmDialog
          title="Revoke admin access?"
          message={
            <>
              This will remove administrative access from{' '}
              <span className="font-medium">{confirmRevoke.email}</span>. They will keep their regular account
              but will no longer be able to sign in to the admin panel.
            </>
          }
          confirmLabel="Yes, revoke access"
          danger
          onConfirm={() => handleRevoke(confirmRevoke.id)}
          onCancel={() => setConfirmRevoke(null)}
        />
      )}
    </div>
  );
}
