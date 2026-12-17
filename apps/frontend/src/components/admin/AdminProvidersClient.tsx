'use client';

import { useEffect, useState } from 'react';
import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { DashboardPageHeader } from '../DashboardPageHeader';
import { ToggleSwitch } from '../ToggleSwitch';
import { Modal } from '../Modal';
import { ConfirmDialog } from '../ConfirmDialog';
import { TooltipProvider } from '../Tooltip';
import { CheckIcon, EditIcon, PlusIcon, RefreshIcon, TrashIcon, XIcon } from '../icons';
import { useCurrentRole } from '@/hooks/useCurrentRole';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { formatPrice } from '@/lib/format';
import { mutate } from '@/lib/mutate';
import { Paginated } from '@/lib/pagination';

interface AdminProvider {
  id: string;
  providerName: string;
  /** Admin-given nickname distinguishing this account from another account of the same providerName (e.g. two Tell A Bot accounts) — null until set. */
  label: string | null;
  /** Shown next to prices, only to users with "Show provider code" on. */
  shortCode: string | null;
  liveBalanceCents: number;
  isActive: boolean;
  healthStatus: string;
  hasCredentials: boolean;
}

/**
 * Which credential input(s) to show for each coded adapter — mock needs
 * none, sms-man needs one secret, tellabot needs a paired username+key.
 * Matches exactly what each adapter's resolveCredentials()/resolveToken()
 * actually reads (see provider/adapters/*.ts) — adding a real 4th provider
 * always means writing a new adapter class first anyway, so this doesn't
 * need to be more dynamic than that.
 */
const CREDENTIAL_FIELDS: Record<string, { key: 'apiUsername' | 'apiKey'; label: string }[]> = {
  mock: [],
  'sms-man': [{ key: 'apiKey', label: 'API Key' }],
  tellabot: [
    { key: 'apiUsername', label: 'Username' },
    { key: 'apiKey', label: 'API Key' },
  ],
  getatext: [{ key: 'apiKey', label: 'API Key' }],
  'durian-rcs': [
    { key: 'apiUsername', label: 'Name' },
    { key: 'apiKey', label: 'API Key' },
  ],
};

type CredentialDraft = { apiUsername: string; apiKey: string };
const EMPTY_CREDENTIALS: CredentialDraft = { apiUsername: '', apiKey: '' };

function providerDisplayName(p: AdminProvider): string {
  return p.label ? `${p.label} (${p.providerName})` : p.providerName;
}

export function AdminProvidersClient({ initialData }: { initialData: Paginated<AdminProvider> }) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';
  const {
    items: providers,
    total,
    pageCount,
    page,
    setPage,
    limit,
    setLimit,
    searchInput,
    setSearchInput,
    submitSearch,
    clearSearch,
    loading,
    refetch: fetchList,
  } = usePaginatedList<AdminProvider>('/api/admin/providers', initialData);

  // ============= Add Provider (any coded adapter — several accounts per
  // provider are allowed, e.g. two separate Tell A Bot accounts) =============
  const [modalOpen, setModalOpen] = useState(false);
  const [availableNames, setAvailableNames] = useState<string[] | null>(null);
  const [providerName, setProviderName] = useState('');
  const [label, setLabel] = useState('');
  const [credentials, setCredentials] = useState<CredentialDraft>(EMPTY_CREDENTIALS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/providers/available-names', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then(setAvailableNames)
      .catch(() => setAvailableNames([]));
  }, []);

  function openCreate() {
    setProviderName(availableNames?.[0] ?? '');
    setLabel('');
    setCredentials(EMPTY_CREDENTIALS);
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await mutate(
        '/api/admin/providers',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            providerName,
            label,
            ...(credentials.apiKey && { apiKey: credentials.apiKey }),
            ...(credentials.apiUsername && { apiUsername: credentials.apiUsername }),
          }),
        },
        { loading: 'Adding provider…', success: 'Provider added.' },
      );
      setModalOpen(false);
      fetchList({ silent: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add this provider.');
    } finally {
      setSaving(false);
    }
  }

  // Both the Active/Deactivate toggle and Delete now ask for a real Yes
  // before doing anything — flipping which provider actually routes live
  // traffic (or removing its account entirely) isn't something a stray
  // click should be able to do.
  const [confirmToggle, setConfirmToggle] = useState<AdminProvider | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminProvider | null>(null);

  async function toggleActive(provider: AdminProvider) {
    setConfirmToggle(null);
    try {
      await mutate(
        `/api/admin/providers/${provider.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: !provider.isActive }),
        },
        {
          loading: provider.isActive ? 'Deactivating…' : 'Activating…',
          success: provider.isActive ? 'Deactivated.' : 'Activated.',
        },
      );
    } catch {
      return;
    }
    // silent: this is a one-row change with its own toast + the row's own
    // Active badge flipping — a full-table loading flash for it reads as
    // the whole list reloading when nothing but that row actually changed.
    fetchList({ silent: true });
  }

  // ============= Edit credentials =============
  // Credentials are write-only — never read back from the server (see
  // admin-providers.service.ts) — so this form always opens blank, and a
  // blank field on submit means "leave the stored value unchanged", not
  // "clear it".
  const [editingProvider, setEditingProvider] = useState<AdminProvider | null>(null);
  const [editLabel, setEditLabel] = useState('');
  const [editShortCode, setEditShortCode] = useState('');
  const [editCredentials, setEditCredentials] = useState<CredentialDraft>(EMPTY_CREDENTIALS);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  function openEdit(provider: AdminProvider) {
    setEditingProvider(provider);
    setEditLabel(provider.label ?? '');
    setEditShortCode(provider.shortCode ?? '');
    setEditCredentials(EMPTY_CREDENTIALS);
    setEditError(null);
  }

  async function handleEditSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProvider) return;
    setEditSaving(true);
    setEditError(null);
    try {
      await mutate(
        `/api/admin/providers/${editingProvider.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(editLabel !== (editingProvider.label ?? '') && { label: editLabel }),
            ...(editShortCode !== (editingProvider.shortCode ?? '') && { shortCode: editShortCode }),
            ...(editCredentials.apiKey && { apiKey: editCredentials.apiKey }),
            ...(editCredentials.apiUsername && { apiUsername: editCredentials.apiUsername }),
          }),
        },
        { loading: 'Saving changes…', success: 'Changes saved.' },
      );
      setEditingProvider(null);
      fetchList({ silent: true });
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update this provider.');
    } finally {
      setEditSaving(false);
    }
  }

  // ============= Delete =============
  // A provider with any rental history can't be deleted (real FK
  // constraint, not just a UI rule — see admin-providers.service.ts); the
  // backend's error message explains that and points at Deactivate instead
  // — mutate()'s own error toast surfaces it as-is, no separate inline copy
  // needed.
  async function handleDelete(provider: AdminProvider) {
    setConfirmDelete(null);
    try {
      await mutate(
        `/api/admin/providers/${provider.id}`,
        { method: 'DELETE' },
        { loading: 'Deleting…', success: 'Provider deleted.' },
      );
    } catch {
      return;
    }
    fetchList({ silent: true });
  }

  // ============= Verify (real health check) =============
  // healthStatus starts "unknown" and *stays* unknown forever unless an
  // admin explicitly checks it here — nothing in the backend polls this on
  // its own (see admin-providers.service.ts's verifyHealth() docstring).
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  async function handleVerify(provider: AdminProvider) {
    setVerifyingId(provider.id);
    try {
      await mutate(
        `/api/admin/providers/${provider.id}/verify-health`,
        { method: 'POST' },
        { loading: `Verifying ${providerDisplayName(provider)}…`, success: 'Verified.' },
      );
    } catch {
      return;
    } finally {
      setVerifyingId(null);
    }
    fetchList({ silent: true });
  }

  const createFields = CREDENTIAL_FIELDS[providerName] ?? [];
  const editFields = editingProvider ? (CREDENTIAL_FIELDS[editingProvider.providerName] ?? []) : [];

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col">
        <DashboardPageHeader
          title="Providers"
          subtitle="Wholesale SMS provider accounts and their live health."
          action={
            canMutate && (
              <button
                onClick={openCreate}
                className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
              >
                <PlusIcon width={16} height={16} /> Add Provider
              </button>
            )
          }
        />

        <div className="mb-4 shrink-0">
          <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={submitSearch} onClear={clearSearch} placeholder="Search providers..." />
        </div>

        <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
          <div className="relative min-h-0 flex-1 overflow-auto">
            {loading && <LoadingOverlay />}
            <table className="w-full min-w-[960px] text-sm">
              <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
                <tr>
                  <th className="pb-2 font-medium">Account Name</th>
                  <th className="pb-2 font-medium">Provider</th>
                  <th className="pb-2 font-medium">Short code</th>
                  <th className="pb-2 font-medium">Live balance</th>
                  <th className="pb-2 font-medium">Health</th>
                  <th className="pb-2 font-medium">Active</th>
                  <th className="pb-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody>
                {providers.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-2 font-medium text-slate-900 dark:text-slate-100">{p.label || <span className="italic text-slate-400 dark:text-slate-500">Unnamed</span>}</td>
                    <td className="py-2 capitalize text-slate-600 dark:text-slate-400">{p.providerName}</td>
                    <td className="py-2 font-medium text-slate-900 dark:text-slate-100">{p.shortCode || '—'}</td>
                    <td className="py-2 text-slate-600 dark:text-slate-400">{formatPrice(p.liveBalanceCents)}</td>
                    <td className="py-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                          p.healthStatus === 'healthy'
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                            : p.healthStatus === 'down'
                              ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400'
                              : p.healthStatus === 'degraded'
                                ? 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {p.healthStatus === 'healthy' && <CheckIcon width={11} height={11} />}
                        {p.healthStatus === 'down' && <XIcon width={11} height={11} />}
                        {p.healthStatus === 'healthy'
                          ? 'Verified'
                          : p.healthStatus === 'down'
                            ? 'Down'
                            : p.healthStatus === 'degraded'
                              ? 'Degraded'
                              : 'Not verified'}
                      </span>
                    </td>
                    <td className="py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          p.isActive
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        {p.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {canMutate ? (
                        <span className="inline-flex items-center gap-2">
                          <ToggleSwitch
                            checked={p.isActive}
                            onChange={() => setConfirmToggle(p)}
                            label={p.isActive ? 'Deactivate' : 'Activate'}
                          />
                          <button
                            onClick={() => openEdit(p)}
                            title="Edit"
                            aria-label="Edit"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
                          >
                            <EditIcon width={15} height={15} />
                          </button>
                          <button
                            onClick={() => setConfirmDelete(p)}
                            title="Delete"
                            aria-label="Delete"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                          >
                            <TrashIcon width={15} height={15} />
                          </button>
                          {/* CheckIcon (what this used before) doubles as the Health
                              badge's own "Verified" glyph a few columns over — same
                              icon for "click to check" and "already checked" read as
                              the same thing. RefreshIcon reads as the recheck action
                              it actually is, and spins while the real API call runs. */}
                          <button
                            onClick={() => handleVerify(p)}
                            disabled={verifyingId === p.id}
                            title="Verify — real API call, updates Health and Live balance"
                            aria-label="Verify health"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-600 disabled:opacity-50 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-emerald-400"
                          >
                            <RefreshIcon
                              width={15}
                              height={15}
                              className={verifyingId === p.id ? 'animate-spin' : undefined}
                            />
                          </button>
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400 dark:text-slate-500">View only</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {providers.length === 0 && <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No providers found.</p>}
          </div>

          <div className="mt-3 shrink-0">
            <TablePagination
              page={page}
              pageCount={pageCount}
              totalItems={total}
              onPageChange={setPage}
              pageSize={limit}
              onPageSizeChange={setLimit}
            />
          </div>
        </div>

        {modalOpen && (
          <Modal title="Add Provider" onClose={() => setModalOpen(false)}>
            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Account Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Tell A Bot — Reseller 2"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Provider</label>
                <select
                  required
                  value={providerName}
                  onChange={(e) => {
                    setProviderName(e.target.value);
                    setCredentials(EMPTY_CREDENTIALS);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 capitalize text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  {(availableNames ?? []).map((name) => (
                    <option key={name} value={name} className="capitalize">
                      {name}
                    </option>
                  ))}
                </select>
              </div>
              {createFields.map((field) => (
                <div key={field.key}>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">{field.label}</label>
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    value={credentials[field.key]}
                    onChange={(e) => setCredentials((c) => ({ ...c, [field.key]: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              ))}
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                {createFields.length > 0
                  ? 'Stored encrypted.'
                  : 'This provider needs no credentials.'}{' '}
                Either way, the provider starts <span className="font-medium">Inactive</span> until you verify it and
                switch it on from the table.
              </p>
              <button
                type="submit"
                disabled={
                  saving || !label.trim() || createFields.some((field) => !credentials[field.key].trim())
                }
                className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {saving ? 'Adding…' : 'Add Provider'}
              </button>
              {error && <p className="text-sm text-rose-600">{error}</p>}
            </form>
          </Modal>
        )}

        {editingProvider && (
          <Modal title="Edit Provider" onClose={() => setEditingProvider(null)}>
            <form onSubmit={handleEditSave} className="space-y-4 text-sm">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Account Name</label>
                <input
                  type="text"
                  required
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="provider-short-code" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Short code
                </label>
                <input
                  id="provider-short-code"
                  type="text"
                  maxLength={10}
                  value={editShortCode}
                  onChange={(e) => setEditShortCode(e.target.value)}
                  placeholder="e.g. G"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                  Shown next to prices, only to users you turn &quot;Show provider code&quot; on for in Users.
                </p>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
                <span className="capitalize text-slate-700 dark:text-slate-300">{editingProvider.providerName}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    editingProvider.hasCredentials
                      ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                      : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {editingProvider.hasCredentials ? 'Configured' : 'Not configured'}
                </span>
              </div>
              {editFields.length === 0 ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">This provider needs no credentials.</p>
              ) : (
                <>
                  {editFields.map((field) => (
                    <div key={field.key}>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">{field.label}</label>
                      <input
                        type="text"
                        autoComplete="off"
                        placeholder={editingProvider.hasCredentials ? '•••••••• (leave blank to keep)' : 'Not set'}
                        value={editCredentials[field.key]}
                        onChange={(e) => setEditCredentials((c) => ({ ...c, [field.key]: e.target.value }))}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  ))}
                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    Stored encrypted, never shown back here. Leave a field blank to keep its current value unchanged.
                  </p>
                </>
              )}
              <button
                type="submit"
                disabled={editSaving || !editLabel.trim()}
                className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {editSaving ? 'Saving…' : 'Save Changes'}
              </button>
              {editError && <p className="text-sm text-rose-600">{editError}</p>}
            </form>
          </Modal>
        )}

        {confirmToggle && (
          <ConfirmDialog
            title={confirmToggle.isActive ? 'Deactivate provider?' : 'Activate provider?'}
            message={
              confirmToggle.isActive ? (
                <>
                  <span className="font-medium capitalize">{providerDisplayName(confirmToggle)}</span> will stop being
                  used for new rentals. Rentals already in progress through it are unaffected.
                </>
              ) : (
                <>
                  <span className="font-medium capitalize">{providerDisplayName(confirmToggle)}</span> will start being
                  eligible for new rentals right away.
                </>
              )
            }
            confirmLabel="Yes"
            danger={confirmToggle.isActive}
            onConfirm={() => toggleActive(confirmToggle)}
            onCancel={() => setConfirmToggle(null)}
          />
        )}

        {confirmDelete && (
          <ConfirmDialog
            title="Delete provider?"
            message={
              <>
                <span className="font-medium capitalize">{providerDisplayName(confirmDelete)}</span> will be removed
                entirely. This only works if it has no rental history — otherwise Deactivate is the safe option.
              </>
            }
            confirmLabel="Yes, delete"
            danger
            onConfirm={() => handleDelete(confirmDelete)}
            onCancel={() => setConfirmDelete(null)}
          />
        )}
      </div>
    </TooltipProvider>
  );
}
