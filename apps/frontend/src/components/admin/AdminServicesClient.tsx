'use client';

import { useState } from 'react';
import Select from 'react-select';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Modal } from '@/components/Modal';
import { TablePagination } from '@/components/TablePagination';
import { SearchInput } from '@/components/SearchInput';
import { LoadingOverlay } from '@/components/LoadingOverlay';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { EditIcon, PlusIcon, TrashIcon } from '@/components/icons';
import { useCurrentRole } from '@/hooks/useCurrentRole';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { formatPrice } from '@/lib/format';
import { mutate } from '@/lib/mutate';
import { Paginated } from '@/lib/pagination';

interface ActiveProvider {
  id: string;
  providerName: string;
  /** Distinguishes this account from another account of the same providerName (e.g. two Tell A Bot accounts) — null until an admin sets one. */
  label: string | null;
}

interface AdminService {
  id: string;
  name: string;
  code: string;
  basePriceCents: number;
  ltrDailyPriceCents: number | null;
  iconUrl: string | null;
  displayOrder: number | null;
  isActive: boolean;
  providerMappings: { providerAccount: ActiveProvider; providerCostCents?: number }[];
}

interface CatalogEntry {
  providerServiceCode: string;
  shortTermAvailable: number;
  longTermAvailable?: number;
  wholesaleCostCents?: number;
  ltrWholesaleCostCents?: number;
}

const EMPTY_FORM = { name: '', code: '', basePriceCents: '', ltrDailyPriceCents: '', iconUrl: '', displayOrder: '', providerServiceCode: '', providerCostCents: '' };

/** One provider's cost for a service, editable in place. Saving re-prices the service. */
function ProviderCostEditor({
  serviceId,
  providerAccountId,
  label,
  costCents,
  onSaved,
}: {
  serviceId: string;
  providerAccountId: string;
  label: string;
  costCents?: number;
  onSaved: () => void;
}) {
  const [value, setValue] = useState(costCents !== undefined ? (costCents / 100).toFixed(2) : '');
  const [saving, setSaving] = useState(false);

  async function save() {
    const cents = Math.round(Number(value) * 100);
    if (!Number.isFinite(cents) || cents < 0) return;
    setSaving(true);
    try {
      await mutate(
        `/api/admin/services/${serviceId}/provider-cost`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ providerAccountId, providerCostCents: cents }),
        },
        { loading: 'Saving cost…', success: 'Cost saved.' },
      );
      onSaved();
    } catch {
      // mutate() already showed the error toast.
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="min-w-0 truncate">{label}</span>
      <input
        type="number"
        min="0"
        step="0.01"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-label={`Cost for ${label}`}
        className="w-20 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right text-xs dark:border-slate-700 dark:bg-slate-800"
      />
      <button
        type="button"
        onClick={save}
        disabled={saving}
        className="rounded bg-indigo-600 px-2 py-0.5 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        Save
      </button>
    </div>
  );
}

export function AdminServicesClient({ initialData }: { initialData: Paginated<AdminService> }) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';
  const {
    items: services,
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
  } = usePaginatedList<AdminService>('/api/admin/services', initialData);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminService | null>(null);

  // ============= Provider → catalog picker (create mode only) =============
  // Pick a provider first, then a real service from that provider's own
  // live catalog — its native code and wholesale cost auto-fill instead of
  // being hand-typed. Only providers whose adapter exposes a catalog
  // (currently Tell A Bot) support this; others fall back to the plain
  // manual code/cost fields below, same as before this existed.
  const [providers, setProviders] = useState<ActiveProvider[]>([]);
  const [selectedProviderId, setSelectedProviderId] = useState('');
  const [catalog, setCatalog] = useState<CatalogEntry[] | null>(null);
  // True when the catalog above is sample data (the provider is
  // catalog-capable but has no real credentials configured yet) rather than
  // a real, live response — see AdminProvidersService.getCatalog.
  const [catalogIsDemo, setCatalogIsDemo] = useState(false);
  const [selectedProviderServiceCode, setSelectedProviderServiceCode] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogUnsupported, setCatalogUnsupported] = useState<string | null>(null);

  async function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setSelectedProviderId('');
    setCatalog(null);
    setCatalogIsDemo(false);
    setSelectedProviderServiceCode('');
    setCatalogUnsupported(null);
    setModalOpen(true);

    // Every configured provider, not just currently-active ones — browsing
    // a provider's catalog to prep a service for it is independent of
    // whether that provider is live-routing traffic right now.
    try {
      const res = await fetch('/api/admin/providers?limit=50', { cache: 'no-store' });
      if (res.ok) {
        const data: { items: ActiveProvider[] } = await res.json();
        setProviders(data.items);
      } else {
        setError('Could not load providers. Please try again.');
      }
    } catch {
      setError('Could not reach the server. Please try again.');
    }
  }

  function openEdit(service: AdminService) {
    setEditingId(service.id);
    setForm({
      name: service.name,
      code: service.code,
      basePriceCents: (service.basePriceCents / 100).toFixed(2),
      ltrDailyPriceCents: service.ltrDailyPriceCents ? (service.ltrDailyPriceCents / 100).toFixed(2) : '',
      iconUrl: service.iconUrl ?? '',
      displayOrder: service.displayOrder != null ? String(service.displayOrder) : '',
      providerServiceCode: '',
      providerCostCents: '',
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleProviderChange(providerId: string) {
    setSelectedProviderId(providerId);
    setCatalog(null);
    setCatalogIsDemo(false);
    setSelectedProviderServiceCode('');
    setCatalogUnsupported(null);
    setForm((f) => ({ ...f, providerServiceCode: '', providerCostCents: '' }));
    if (!providerId) return;

    setCatalogLoading(true);
    try {
      const res = await fetch(`/api/admin/providers/${providerId}/catalog`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setCatalogUnsupported(data.message ?? "This provider doesn't support live catalog browsing — enter service details manually.");
        return;
      }
      const { isDemo, entries }: { isDemo: boolean; entries: CatalogEntry[] } = data;
      setCatalog(entries);
      setCatalogIsDemo(isDemo);
    } catch {
      setCatalogUnsupported('Could not load this provider’s catalog — enter service details manually.');
    } finally {
      setCatalogLoading(false);
    }
  }

  function handleCatalogServiceChange(providerServiceCode: string) {
    setSelectedProviderServiceCode(providerServiceCode);
    const entry = catalog?.find((c) => c.providerServiceCode === providerServiceCode);
    if (!entry) return;
    // Fully derived from the provider's own catalog entry, not a typing
    // suggestion — Name/Code/provider code/provider cost are no longer
    // editable inputs once a catalog service is picked (see catalogPicked
    // below); only the retail price stays a manual, required field.
    setForm((f) => ({
      ...f,
      name: entry.providerServiceCode.charAt(0).toUpperCase() + entry.providerServiceCode.slice(1),
      code: entry.providerServiceCode.toLowerCase().replace(/\s+/g, '-'),
      providerServiceCode: entry.providerServiceCode,
      providerCostCents: entry.wholesaleCostCents !== undefined ? (entry.wholesaleCostCents / 100).toFixed(2) : '',
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const ltrDailyPriceCents = form.ltrDailyPriceCents ? Math.round(Number(form.ltrDailyPriceCents) * 100) : 0;
      const body = editingId
        ? { name: form.name, code: form.code, basePriceCents: Math.round(Number(form.basePriceCents) * 100), ltrDailyPriceCents, iconUrl: form.iconUrl.trim() || null, displayOrder: form.displayOrder ? Number(form.displayOrder) : null }
        : {
            name: form.name,
            code: form.code,
            basePriceCents: Math.round(Number(form.basePriceCents) * 100),
            ltrDailyPriceCents,
            iconUrl: form.iconUrl.trim() || null,
            displayOrder: form.displayOrder ? Number(form.displayOrder) : null,
            providerServiceCode: form.providerServiceCode,
            providerCostCents: Math.round(Number(form.providerCostCents) * 100),
            ...(selectedProviderId && { providerAccountId: selectedProviderId }),
          };

      await mutate(
        editingId ? `/api/admin/services/${editingId}` : '/api/admin/services',
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
        editingId
          ? { loading: 'Saving service…', success: 'Service saved.' }
          : { loading: 'Adding service…', success: 'Service added.' },
      );
      setModalOpen(false);
      fetchList({ silent: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not ${editingId ? 'save' : 'create'} the service.`);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(service: AdminService) {
    try {
      await mutate(
        `/api/admin/services/${service.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: !service.isActive }),
        },
        {
          loading: service.isActive ? 'Disabling…' : 'Enabling…',
          success: service.isActive ? 'Disabled.' : 'Enabled.',
        },
      );
    } catch {
      return;
    }
    fetchList({ silent: true });
  }

  // A service with any rental history can't be deleted (real FK constraint,
  // not just a UI rule — see admin-services.service.ts) — the backend's
  // error message explains that and points at Disable instead — mutate()'s
  // own error toast surfaces it as-is, no separate inline copy needed.
  async function handleDelete(service: AdminService) {
    setConfirmDelete(null);
    try {
      await mutate(
        `/api/admin/services/${service.id}`,
        { method: 'DELETE' },
        { loading: 'Deleting…', success: 'Service deleted.' },
      );
    } catch {
      return;
    }
    fetchList({ silent: true });
  }

  const manualProviderEntry = editingId === null && (catalogUnsupported !== null || selectedProviderId === '');
  const selectedCatalogEntry = catalog?.find((c) => c.providerServiceCode === selectedProviderServiceCode) ?? null;
  // A real catalog service has been picked — Name/Code/provider identity are
  // fully derived from it, so only the retail price (and optionally the
  // provider's own wholesale cost, when the catalog didn't report one)
  // still needs a manual, required input.
  const catalogPicked = editingId === null && selectedCatalogEntry !== null;
  // A real provider catalog (Tell A Bot's especially) can run into the
  // hundreds of entries — a plain native <select> with that many <option>s
  // triggers the browser's own multi-column dropdown rendering, which
  // isn't bounded by the modal and spills off the right edge of the
  // screen. react-select's menu is always a single, contained, scrollable
  // column (see menuList below) regardless of option count, and as a
  // bonus gets free type-to-filter over a list this long.
  const catalogSelectOptions = (catalog ?? []).map((c) => ({
    value: c.providerServiceCode,
    label: `${c.providerServiceCode}${
      c.wholesaleCostCents !== undefined ? ` — ${formatPrice(c.wholesaleCostCents)} wholesale` : ''
    } (~${c.shortTermAvailable} available)`,
  }));

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader
        title="Services & Pricing"
        subtitle="Manage every service DiceSMS resells, its retail price, and provider mapping."
        action={
          canMutate && (
            <button
              onClick={openCreate}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              <PlusIcon width={16} height={16} /> Add Service
            </button>
          )
        }
      />

      <div className="mb-4 shrink-0">
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={submitSearch} onClear={clearSearch} placeholder="Search services..." />
      </div>

      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[900px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Name</th>
                <th className="pb-2 font-medium">Code</th>
                <th className="pb-2 font-medium">Provider</th>
                <th className="pb-2 font-medium">Retail Price</th>
                <th className="pb-2 font-medium">LTR Price / day</th>
                <th className="pb-2 font-medium">Active</th>
                <th className="pb-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-2 text-slate-900 dark:text-slate-100">{s.name}</td>
                  <td className="py-2 font-mono text-slate-600 dark:text-slate-400">{s.code}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">
                    {s.providerMappings.length > 0 ? (
                      <div className="flex flex-col gap-1">
                        {s.providerMappings.map((m) => (
                          <ProviderCostEditor
                            key={m.providerAccount.id}
                            serviceId={s.id}
                            providerAccountId={m.providerAccount.id}
                            label={m.providerAccount.label ? `${m.providerAccount.label} (${m.providerAccount.providerName})` : m.providerAccount.providerName}
                            costCents={m.providerCostCents}
                            onSaved={() => fetchList({ silent: true })}
                          />
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-300 dark:text-slate-600">—</span>
                    )}
                  </td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">{formatPrice(s.basePriceCents)}</td>
                  <td className="py-2 text-slate-600 dark:text-slate-400">
                    {s.ltrDailyPriceCents ? formatPrice(s.ltrDailyPriceCents) : <span className="text-slate-300 dark:text-slate-600">—</span>}
                  </td>
                  <td className="py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        s.isActive
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {s.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">
                    {canMutate ? (
                      <span className="inline-flex items-center gap-2">
                        <ToggleSwitch
                          checked={s.isActive}
                          onChange={() => toggleActive(s)}
                          label={s.isActive ? 'Disable' : 'Enable'}
                        />
                        <button
                          onClick={() => openEdit(s)}
                          title="Edit"
                          aria-label="Edit"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-indigo-400"
                        >
                          <EditIcon width={15} height={15} />
                        </button>
                        <button
                          onClick={() => setConfirmDelete(s)}
                          title="Delete"
                          aria-label="Delete"
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                        >
                          <TrashIcon width={15} height={15} />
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
          {services.length === 0 && <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No services found.</p>}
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
        <Modal title={editingId ? 'Edit Service' : 'Add Service'} onClose={() => setModalOpen(false)} maxWidthClassName="max-w-xl">
          <form onSubmit={handleSave} className="space-y-4 text-sm">
            {!editingId && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">1. Provider</label>
                  <select
                    required
                    value={selectedProviderId}
                    onChange={(e) => handleProviderChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="">Select a provider…</option>
                    {providers.map((p) => (
                      <option key={p.id} value={p.id} className="capitalize">
                        {p.label ? `${p.label} (${p.providerName})` : p.providerName}
                      </option>
                    ))}
                  </select>
                </div>

                {catalogLoading && <p className="text-xs text-slate-400 dark:text-slate-500">Loading this provider&apos;s service list…</p>}

                {catalogUnsupported && <p className="text-xs text-amber-600 dark:text-amber-400">{catalogUnsupported}</p>}

                {catalog && (
                  <div>
                    {(() => {
                      const selected = providers.find((p) => p.id === selectedProviderId);
                      const selectedLabel = selected
                        ? selected.label
                          ? `${selected.label} (${selected.providerName})`
                          : selected.providerName
                        : '';
                      return (
                        <label className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                          2. Service (from {selectedLabel}&apos;s {catalogIsDemo ? 'sample' : 'live'} catalog)
                          {catalogIsDemo && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
                              Demo data
                            </span>
                          )}
                        </label>
                      );
                    })()}
                    {catalogIsDemo && (
                      <p className="mb-1.5 text-xs text-amber-600 dark:text-amber-400">
                        This provider has no real credentials configured yet, so these are sample services — real ones will show automatically once credentials are set.
                      </p>
                    )}
                    <Select
                      inputId="catalog-service-select"
                      unstyled
                      options={catalogSelectOptions}
                      value={catalogSelectOptions.find((o) => o.value === selectedProviderServiceCode) ?? null}
                      onChange={(opt) => handleCatalogServiceChange(opt?.value ?? '')}
                      placeholder="Select a service…"
                      noOptionsMessage={() => 'No services match'}
                      classNames={{
                        control: ({ isFocused }) =>
                          `rounded-lg border bg-white px-2.5 py-1 text-sm shadow-sm transition-colors dark:bg-slate-800 ${
                            isFocused ? 'border-indigo-500 ring-2 ring-indigo-500/20' : 'border-slate-200 dark:border-slate-700'
                          }`,
                        placeholder: () => 'text-slate-400 dark:text-slate-500',
                        input: () => 'text-slate-900 dark:text-slate-100',
                        singleValue: () => 'text-slate-900 dark:text-slate-100',
                        menu: () => 'relative z-10 mt-1 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden dark:border-slate-700 dark:bg-slate-900',
                        menuList: () => 'max-h-64 overflow-y-auto py-1.5',
                        option: ({ isFocused, isSelected }) =>
                          `px-3 py-2 cursor-pointer text-sm ${
                            isSelected
                              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-400'
                              : isFocused
                                ? 'bg-slate-50 text-slate-900 dark:bg-slate-800 dark:text-slate-100'
                                : 'bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100'
                          }`,
                        noOptionsMessage: () => 'px-3 py-6 text-center text-sm text-slate-400 dark:text-slate-500',
                        indicatorSeparator: () => 'hidden',
                        dropdownIndicator: () => 'shrink-0 text-slate-400 px-1.5 dark:text-slate-500',
                        clearIndicator: () => 'shrink-0 text-slate-400 px-1.5 cursor-pointer hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300',
                      }}
                    />
                  </div>
                )}

                {catalogPicked && selectedCatalogEntry && (
                  <div className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                    <p>
                      <span className="font-medium">Name:</span> {form.name}
                      <span className="mx-2 text-emerald-300 dark:text-emerald-600">·</span>
                      <span className="font-medium">Code:</span> {form.code}
                      <span className="mx-2 text-emerald-300 dark:text-emerald-600">·</span>
                      <span className="font-medium">Provider&apos;s code:</span> {form.providerServiceCode}
                    </p>
                    <p>
                      <span className="font-medium">Cost to us (wholesale):</span>{' '}
                      {selectedCatalogEntry.wholesaleCostCents !== undefined ? formatPrice(selectedCatalogEntry.wholesaleCostCents) : 'not reported — enter below'}
                    </p>
                    <p className="pt-1 text-emerald-600 dark:text-emerald-400">All auto-filled from the provider — just set what YOU charge the customer below.</p>
                  </div>
                )}
              </div>
            )}

            {catalogPicked && selectedCatalogEntry?.wholesaleCostCents === undefined && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Cost to us — wholesale (USD, not reported by this provider)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={form.providerCostCents}
                  onChange={(e) => setForm({ ...form, providerCostCents: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
            )}

            {(editingId !== null || !catalogPicked) && (
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Name</label>
                  <input
                    placeholder="e.g. WhatsApp"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Code</label>
                  <input
                    placeholder="e.g. wa"
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {editingId && (
                    <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                      This is the lookup key rentals and the legacy API use — changing it breaks anything already
                      referencing the old code.
                    </p>
                  )}
                </div>
                {!editingId && manualProviderEntry && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Provider&apos;s service code</label>
                      <input
                        placeholder="e.g. wa"
                        required
                        value={form.providerServiceCode}
                        onChange={(e) => setForm({ ...form, providerServiceCode: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Cost to us — wholesale (USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={form.providerCostCents}
                        onChange={(e) => setForm({ ...form, providerCostCents: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  What the customer pays (USD) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={form.basePriceCents}
                  onChange={(e) => setForm({ ...form, basePriceCents: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Long-term price per day (USD, optional)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.ltrDailyPriceCents}
                  onChange={(e) => setForm({ ...form, ltrDailyPriceCents: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Leave blank to keep long-term rental unavailable for this service.</p>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Display order (optional)</label>
              <input
                type="number"
                min="0"
                step="1"
                value={form.displayOrder}
                onChange={(e) => setForm({ ...form, displayOrder: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Lower numbers show first on the pricing page. Leave blank to sort by name.</p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Icon URL (https, optional)</label>
              <input
                type="url"
                value={form.iconUrl}
                onChange={(e) => setForm({ ...form, iconUrl: e.target.value })}
                placeholder="https://…/logo.png"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">Leave blank to use the built-in icon or the first letter.</p>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Service'}
            </button>
            {error && <p className="text-sm text-rose-600">{error}</p>}
          </form>
        </Modal>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete service?"
          message={
            <>
              Delete <span className="font-medium">{confirmDelete.name}</span>? This action cannot be undone.
            </>
          }
          confirmLabel="Yes, delete"
          danger
          onConfirm={() => handleDelete(confirmDelete)}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}
