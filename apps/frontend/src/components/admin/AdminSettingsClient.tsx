'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { Modal } from '@/components/Modal';
import { EditIcon, PlusIcon, TrashIcon } from '@/components/icons';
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
  providerLowBalanceThresholdCents: number;
  durianCreditsPerDollar: number;
  defaultRentMinutes: number;
  depositMode: string;
  admins: Admin[];
}

/**
 * Just the two sections that are actually built (General, Admin Team),
 * stacked on one page — no tab/nav switcher. A tab control earned its keep
 * when this page also had Notifications/Security placeholders (4 sections);
 * with only two real ones left, switching between them added a click for
 * no reason over just showing both.
 */
export function AdminSettingsClient({
  initialSettings,
  currentAdminId,
  currentAdminFullName,
}: {
  initialSettings: Settings;
  currentAdminId: string | null;
  currentAdminFullName: string;
}) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';

  // Admin/staff accounts are blocked from /profile (client-area only — see
  // proxy.ts and RoleGuard), so this is the only place one can change their
  // own display name — the same name blog.service.ts now shows live as the
  // post's byline (BlogPost.authorId), instead of the name frozen at the
  // post's creation time.
  const [fullName, setFullName] = useState(currentAdminFullName);
  const [savingName, setSavingName] = useState(false);
  const [nameStatus, setNameStatus] = useState<string | null>(null);

  async function handleSaveName(e: React.FormEvent) {
    e.preventDefault();
    setSavingName(true);
    setNameStatus(null);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName }),
      });
      const data = await res.json().catch(() => ({}));
      setNameStatus(res.ok ? 'Saved.' : (data.message ?? 'Could not save.'));
    } catch {
      setNameStatus('Could not reach the server. Please try again.');
    } finally {
      setSavingName(false);
    }
  }

  const [siteName, setSiteName] = useState(initialSettings.siteName);
  const [supportEmail, setSupportEmail] = useState(initialSettings.supportEmail);
  const [resendSurchargePercent, setResendSurchargePercent] = useState(
    String(initialSettings.shortTermResendSurchargePercent),
  );
  const [lowBalanceThreshold, setLowBalanceThreshold] = useState(
    (initialSettings.providerLowBalanceThresholdCents / 100).toFixed(2),
  );
  const [durianCredits, setDurianCredits] = useState(String(initialSettings.durianCreditsPerDollar));
  const [defaultRentMinutes, setDefaultRentMinutes] = useState(String(initialSettings.defaultRentMinutes));
  const [depositMode, setDepositMode] = useState(initialSettings.depositMode);
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [generalStatus, setGeneralStatus] = useState<string | null>(null);

  const [admins, setAdmins] = useState(initialSettings.admins);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<Admin | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<Admin | null>(null);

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
          providerLowBalanceThresholdCents: Math.round(Number(lowBalanceThreshold) * 100),
          durianCreditsPerDollar: Number(durianCredits),
          defaultRentMinutes: Number(defaultRentMinutes),
          depositMode,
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

  // Both let mutate()'s thrown Error propagate to the modal's own submit
  // handler, which displays it inline (in the modal, not behind it) and
  // keeps the modal open on failure — rather than catching it here.

  /** email-only grants an existing account; email+password creates a brand-new, pre-verified admin directly. */
  async function handleAddAdmin(email: string, password: string) {
    const res = await mutate(
      '/api/admin/settings/admins',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(password ? { email, password } : { email }),
      },
      { loading: 'Adding admin…', success: 'Admin added.' },
    );
    const data = await res.json();
    setAdmins((prev) => [...prev, data]);
    setAddModalOpen(false);
  }

  /** newPassword left empty means "don't change the password", not "clear it" — the backend requires at least one field either way. */
  async function handleEditAdmin(id: string, email: string, newPassword: string) {
    const res = await mutate(
      `/api/admin/settings/admins/${id}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newPassword ? { email, password: newPassword } : { email }),
      },
      { loading: 'Saving…', success: 'Admin updated.' },
    );
    const data = await res.json();
    setAdmins((prev) => prev.map((a) => (a.id === id ? data : a)));
    setEditingAdmin(null);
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
    <div>
      <DashboardPageHeader
        title="Settings"
        subtitle="Platform-wide configuration and admin access."
        action={
          canMutate ? (
            <button
              onClick={() => setAddModalOpen(true)}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              <PlusIcon width={14} height={14} /> Add Admin
            </button>
          ) : undefined
        }
      />

      <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">My Account</h2>
            <form onSubmit={handleSaveName} className="mt-4 max-w-sm space-y-4">
              <div>
                <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Full name</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  maxLength={100}
                  placeholder="Your name"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  Shown as the byline on blog posts you write — renaming here updates it on every post you&apos;ve authored, not just new ones.
                </p>
              </div>
              {nameStatus && <p className="text-sm text-slate-600 dark:text-slate-400">{nameStatus}</p>}
              <button
                type="submit"
                disabled={savingName}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {savingName ? 'Saving…' : 'Save'}
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">General</h2>
            <form onSubmit={handleSaveGeneral} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
              </div>
              <div className="max-w-sm">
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
              <div className="max-w-sm">
                <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">
                  Provider low-balance threshold ($)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  step={0.01}
                  value={lowBalanceThreshold}
                  onChange={(e) => setLowBalanceThreshold(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  A provider is switched off automatically when its own wallet balance drops below this, and any service only that provider carries switches off with it. It never re-enables a provider on its own — top the balance back up and flip it Active again from Providers.
                </p>
              </div>
              <div className="max-w-sm">
                <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">
                  Durian credits per US dollar
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  step={1}
                  value={durianCredits}
                  onChange={(e) => setDurianCredits(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  Used to convert a Durian service&apos;s credit price into our wholesale cost (cost in cents = credits × 100 ÷ this number). Currently 680 credits = $1.
                </p>
              </div>
              <div className="max-w-sm">
                <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">
                  Default rent time (minutes)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  step={1}
                  value={defaultRentMinutes}
                  onChange={(e) => setDefaultRentMinutes(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  How long a freshly-rented number (short-term, not long-term) waits for an SMS before it auto-expires — applies to every service uniformly, not set per service.
                </p>
              </div>
              <div className="max-w-sm">
                <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Deposit mode</label>
                <select
                  value={depositMode}
                  onChange={(e) => setDepositMode(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="automatic">Automatic (Plisio/CoinGate hosted checkout)</option>
                  <option value="manual">Manual (admin-managed crypto addresses)</option>
                </select>
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  Manual mode shows customers the active addresses from{' '}
                  <a href="/admin/manual-deposits" className="text-indigo-600 hover:underline dark:text-indigo-400">
                    Manual Deposits
                  </a>{' '}
                  instead of the automatic checkout — every claimed deposit then needs an admin to approve it there before the balance is credited.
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

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Admin Team</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[420px] text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-slate-400 dark:text-slate-500">
                  <tr>
                    <th className="pb-2 font-medium">Email</th>
                    <th className="pb-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {admins.map((admin) => (
                    <tr key={admin.id} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="py-2.5 text-slate-900 dark:text-slate-100">{admin.email}</td>
                      <td className="py-2.5 text-right">
                        {canMutate && (
                          <span className="inline-flex items-center gap-3">
                            <button
                              onClick={() => setEditingAdmin(admin)}
                              title="Edit email/password"
                              aria-label="Edit"
                              className="text-slate-400 hover:text-indigo-600 dark:text-slate-500 dark:hover:text-indigo-400"
                            >
                              <EditIcon width={15} height={15} />
                            </button>
                            <button
                              onClick={() => setConfirmRevoke(admin)}
                              disabled={admin.id === currentAdminId}
                              aria-label="Remove"
                              className="text-slate-400 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-500 dark:hover:text-rose-400"
                              title={admin.id === currentAdminId ? "You can't remove your own admin access" : 'Remove'}
                            >
                              <TrashIcon width={15} height={15} />
                            </button>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {admins.length === 0 && <p className="py-3 text-sm text-slate-400 dark:text-slate-500">No admins yet.</p>}
            </div>

            {adminError && <p className="mt-3 text-sm text-rose-600">{adminError}</p>}
          </div>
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

      {addModalOpen && (
        <AddAdminModal onClose={() => setAddModalOpen(false)} onSubmit={handleAddAdmin} />
      )}

      {editingAdmin && (
        <EditAdminModal
          admin={editingAdmin}
          onClose={() => setEditingAdmin(null)}
          onSubmit={(email, newPassword) => handleEditAdmin(editingAdmin.id, email, newPassword)}
        />
      )}
    </div>
  );
}

function AddAdminModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (email: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add admin.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Add Admin" subtitle="Grant an existing account admin access, or create a brand-new admin account directly." onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@example.com"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Password (optional)</label>
          <input
            type="password"
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Leave blank to grant an existing account"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            {password
              ? 'Creates a brand-new admin account with this email/password — pre-verified, ready to log in immediately.'
              : "Leave blank to promote an existing DiceSMS account instead (they must already have signed up)."}
          </p>
        </div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {submitting ? 'Adding…' : 'Add Admin'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EditAdminModal({
  admin,
  onClose,
  onSubmit,
}: {
  admin: Admin;
  onClose: () => void;
  onSubmit: (email: string, newPassword: string) => Promise<void>;
}) {
  const [email, setEmail] = useState(admin.email);
  const [newPassword, setNewPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(email, newPassword);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update admin.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title="Edit Admin" subtitle="Update this admin's email and/or reset their password." onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">New password</label>
          <input
            type="password"
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Leave blank to keep the current password"
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
          {newPassword && (
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              This immediately signs {admin.email} out of every existing session.
            </p>
          )}
        </div>
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {submitting ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
