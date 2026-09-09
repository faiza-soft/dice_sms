'use client';

import { useEffect, useState } from 'react';
import { TablePagination } from '../TablePagination';
import { SearchInput } from '../SearchInput';
import { LoadingOverlay } from '../LoadingOverlay';
import { DashboardPageHeader } from '../DashboardPageHeader';
import { ToggleSwitch } from '../ToggleSwitch';
import { Modal } from '../Modal';
import { ConfirmDialog } from '../ConfirmDialog';
import { Tooltip, TooltipProvider } from '../Tooltip';
import { CheckIcon, EditIcon, PlusIcon, TrashIcon, XIcon } from '../icons';
import { formatPrice } from '@/lib/format';

interface AdminProvider {
  id: string;
  providerName: string;
  liveBalanceCents: number;
  isActive: boolean;
  healthStatus: string;
  hasCredentials: boolean;
}

interface PaginatedProviders {
  items: AdminProvider[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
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
};

type CredentialDraft = { apiUsername: string; apiKey: string };
const EMPTY_CREDENTIALS: CredentialDraft = { apiUsername: '', apiKey: '' };

export function AdminProvidersClient({ initialData }: { initialData: PaginatedProviders }) {
  const [providers, setProviders] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  // ============= Add Provider (only the still-unconfigured adapters) =============
  const [modalOpen, setModalOpen] = useState(false);
  const [availableNames, setAvailableNames] = useState<string[] | null>(null);
  const [providerName, setProviderName] = useState('');
  const [credentials, setCredentials] = useState<CredentialDraft>(EMPTY_CREDENTIALS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/providers/available-names', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then(setAvailableNames);
  }, []);

  function openCreate() {
    setProviderName(availableNames?.[0] ?? '');
    setCredentials(EMPTY_CREDENTIALS);
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          providerName,
          ...(credentials.apiKey && { apiKey: credentials.apiKey }),
          ...(credentials.apiUsername && { apiUsername: credentials.apiUsername }),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? 'Could not add this provider.');
        return;
      }
      setModalOpen(false);
      setAvailableNames((names) => (names ?? []).filter((n) => n !== providerName));
      fetchList();
    } finally {
      setSaving(false);
    }
  }

  async function fetchList() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/providers?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedProviders = await res.json();
        setProviders(data.items);
        setTotal(data.total);
        setPageCount(data.pageCount);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, search]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  }

  function handleClearSearch() {
    setSearchInput('');
    setSearch('');
    setPage(1);
  }

  // Both the Active/Deactivate toggle and Delete now ask for a real Yes
  // before doing anything — flipping which provider actually routes live
  // traffic (or removing its account entirely) isn't something a stray
  // click should be able to do.
  const [confirmToggle, setConfirmToggle] = useState<AdminProvider | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminProvider | null>(null);

  async function toggleActive(provider: AdminProvider) {
    setConfirmToggle(null);
    await fetch(`/api/admin/providers/${provider.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !provider.isActive }),
    });
    fetchList();
  }

  // ============= Edit credentials =============
  // Credentials are write-only — never read back from the server (see
  // admin-providers.service.ts) — so this form always opens blank, and a
  // blank field on submit means "leave the stored value unchanged", not
  // "clear it".
  const [editingProvider, setEditingProvider] = useState<AdminProvider | null>(null);
  const [editCredentials, setEditCredentials] = useState<CredentialDraft>(EMPTY_CREDENTIALS);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  function openEdit(provider: AdminProvider) {
    setEditingProvider(provider);
    setEditCredentials(EMPTY_CREDENTIALS);
    setEditError(null);
  }

  async function handleEditSave(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProvider) return;
    setEditSaving(true);
    setEditError(null);
    try {
      const res = await fetch(`/api/admin/providers/${editingProvider.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(editCredentials.apiKey && { apiKey: editCredentials.apiKey }),
          ...(editCredentials.apiUsername && { apiUsername: editCredentials.apiUsername }),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.message ?? 'Could not update this provider.');
        return;
      }
      setEditingProvider(null);
      fetchList();
    } finally {
      setEditSaving(false);
    }
  }

  // ============= Delete =============
  // A provider with any rental history can't be deleted (real FK
  // constraint, not just a UI rule — see admin-providers.service.ts); the
  // backend's error message explains that and points at Deactivate
  // instead, so it's shown as-is rather than replaced with something
  // generic.
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function handleDelete(provider: AdminProvider) {
    setConfirmDelete(null);
    setDeleteError(null);
    const res = await fetch(`/api/admin/providers/${provider.id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setDeleteError(data?.message ?? 'Could not delete this provider.');
      return;
    }
    setAvailableNames((names) => (names ? [...names, provider.providerName] : names));
    fetchList();
  }

  // ============= Verify (real health check) =============
  // healthStatus starts "unknown" and *stays* unknown forever unless an
  // admin explicitly checks it here — nothing in the backend polls this on
  // its own (see admin-providers.service.ts's verifyHealth() docstring).
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  async function handleVerify(provider: AdminProvider) {
    setVerifyingId(provider.id);
    setVerifyError(null);
    try {
      const res = await fetch(`/api/admin/providers/${provider.id}/verify-health`, { method: 'POST' });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setVerifyError(data?.message ?? `Could not verify ${provider.providerName}.`);
        return;
      }
      fetchList();
    } finally {
      setVerifyingId(null);
    }
  }

  const nothingLeftToAdd = availableNames !== null && availableNames.length === 0;
  const createFields = CREDENTIAL_FIELDS[providerName] ?? [];
  const editFields = editingProvider ? (CREDENTIAL_FIELDS[editingProvider.providerName] ?? []) : [];

  return (
    <TooltipProvider>
      <div className="flex h-full flex-col">
        <DashboardPageHeader
          title="Providers"
          subtitle="Wholesale SMS provider accounts and their live health."
          action={
            <Tooltip content={nothingLeftToAdd ? 'All supported providers already have an account' : undefined}>
              {/* The span — not the button — is the actual Tooltip trigger.
                  A disabled <button> never receives hover/focus events at
                  all (browser-level, not a Radix limitation), so hovering
                  it directly would never open anything; tabIndex={0} here
                  also makes the hint reachable by keyboard when disabled. */}
              <span tabIndex={nothingLeftToAdd ? 0 : undefined} className="inline-block">
                <button
                  onClick={openCreate}
                  disabled={nothingLeftToAdd}
                  className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-indigo-600"
                >
                  <PlusIcon width={16} height={16} /> Add Provider
                </button>
              </span>
            </Tooltip>
          }
        />

        <div className="mb-4 shrink-0">
          <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={handleSearchSubmit} onClear={handleClearSearch} placeholder="Search providers..." />
        </div>

        {deleteError && (
          <p className="mb-2 shrink-0 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600">{deleteError}</p>
        )}
        {verifyError && (
          <p className="mb-2 shrink-0 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600">{verifyError}</p>
        )}

        <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="relative min-h-0 flex-1 overflow-auto">
            {loading && <LoadingOverlay />}
            <table className="w-full min-w-[840px] text-sm">
              <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="pb-2 font-medium">Provider</th>
                  <th className="pb-2 font-medium">Live balance</th>
                  <th className="pb-2 font-medium">Credentials</th>
                  <th className="pb-2 font-medium">Health</th>
                  <th className="pb-2 font-medium">Active</th>
                  <th className="pb-2 font-medium" />
                </tr>
              </thead>
              <tbody>
                {providers.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100">
                    <td className="py-2 capitalize text-slate-900">{p.providerName}</td>
                    <td className="py-2 text-slate-600">{formatPrice(p.liveBalanceCents)}</td>
                    <td className="py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          p.hasCredentials ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {p.hasCredentials ? 'Configured' : 'Not configured'}
                      </span>
                    </td>
                    <td className="py-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                          p.healthStatus === 'healthy'
                            ? 'bg-emerald-50 text-emerald-600'
                            : p.healthStatus === 'down'
                              ? 'bg-rose-50 text-rose-600'
                              : p.healthStatus === 'degraded'
                                ? 'bg-amber-50 text-amber-600'
                                : 'bg-slate-100 text-slate-500'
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
                          p.isActive ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {p.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-2">
                        <ToggleSwitch
                          checked={p.isActive}
                          onChange={() => setConfirmToggle(p)}
                          label={p.isActive ? 'Deactivate' : 'Activate'}
                        />
                        <button
                          onClick={() => handleVerify(p)}
                          disabled={verifyingId === p.id}
                          title="Verify — real API call, updates Health and Live balance"
                          aria-label="Verify health"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-emerald-600 disabled:opacity-50"
                        >
                          <CheckIcon
                            width={15}
                            height={15}
                            className={verifyingId === p.id ? 'animate-pulse' : undefined}
                          />
                        </button>
                        {(CREDENTIAL_FIELDS[p.providerName]?.length ?? 0) > 0 && (
                          <button
                            onClick={() => openEdit(p)}
                            title="Edit credentials"
                            aria-label="Edit credentials"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                          >
                            <EditIcon width={15} height={15} />
                          </button>
                        )}
                        <button
                          onClick={() => setConfirmDelete(p)}
                          title="Delete"
                          aria-label="Delete"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                        >
                          <TrashIcon width={15} height={15} />
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {providers.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No providers found.</p>}
          </div>

          <div className="mt-3 shrink-0">
            <TablePagination
              page={page}
              pageCount={pageCount}
              totalItems={total}
              onPageChange={setPage}
              pageSize={limit}
              onPageSizeChange={(size) => {
                setLimit(size);
                setPage(1);
              }}
            />
          </div>
        </div>

        {modalOpen && (
          <Modal title="Add Provider" onClose={() => setModalOpen(false)}>
            <form onSubmit={handleSave} className="space-y-4 text-sm">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Provider</label>
                <select
                  required
                  value={providerName}
                  onChange={(e) => {
                    setProviderName(e.target.value);
                    setCredentials(EMPTY_CREDENTIALS);
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 capitalize text-slate-900"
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
                  <label className="mb-1 block text-xs font-medium text-slate-700">{field.label} (optional)</label>
                  <input
                    type="text"
                    autoComplete="off"
                    value={credentials[field.key]}
                    onChange={(e) => setCredentials((c) => ({ ...c, [field.key]: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                  />
                </div>
              ))}
              <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                {createFields.length > 0
                  ? 'Stored encrypted. Leave blank to configure it later via Edit — an unconfigured credential falls back to the server\'s environment variable, if one is set there.'
                  : 'This provider needs no credentials.'}{' '}
                Either way, the provider starts <span className="font-medium">Inactive</span> until you verify it and
                switch it on from the table.
              </p>
              <button
                type="submit"
                disabled={saving}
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
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="capitalize text-slate-700">{editingProvider.providerName}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    editingProvider.hasCredentials ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {editingProvider.hasCredentials ? 'Configured' : 'Not configured'}
                </span>
              </div>
              {editFields.length === 0 ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">This provider needs no credentials.</p>
              ) : (
                <>
                  {editFields.map((field) => (
                    <div key={field.key}>
                      <label className="mb-1 block text-xs font-medium text-slate-700">{field.label}</label>
                      <input
                        type="text"
                        autoComplete="off"
                        placeholder={editingProvider.hasCredentials ? '•••••••• (leave blank to keep)' : 'Not set'}
                        value={editCredentials[field.key]}
                        onChange={(e) => setEditCredentials((c) => ({ ...c, [field.key]: e.target.value }))}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                      />
                    </div>
                  ))}
                  <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                    Stored encrypted, never shown back here. Leave a field blank to keep its current value unchanged.
                  </p>
                </>
              )}
              <button
                type="submit"
                disabled={editSaving || editFields.length === 0}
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
                  <span className="font-medium capitalize">{confirmToggle.providerName}</span> will stop being used
                  for new rentals. Rentals already in progress through it are unaffected.
                </>
              ) : (
                <>
                  <span className="font-medium capitalize">{confirmToggle.providerName}</span> will start being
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
                <span className="font-medium capitalize">{confirmDelete.providerName}</span> will be removed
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
