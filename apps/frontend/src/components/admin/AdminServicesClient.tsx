'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@/components/Modal';
import { TablePagination } from '@/components/TablePagination';
import { SearchInput } from '@/components/SearchInput';
import { LoadingOverlay } from '@/components/LoadingOverlay';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { EditIcon, PlusIcon, TrashIcon } from '@/components/icons';
import { formatPrice } from '@/lib/format';

interface AdminService {
  id: string;
  name: string;
  code: string;
  basePriceCents: number;
  ltrDailyPriceCents: number | null;
  isActive: boolean;
}

interface PaginatedServices {
  items: AdminService[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

interface ActiveProvider {
  id: string;
  providerName: string;
}

interface CatalogEntry {
  providerServiceCode: string;
  shortTermAvailable: number;
  longTermAvailable?: number;
  wholesaleCostCents?: number;
  ltrWholesaleCostCents?: number;
}

const EMPTY_FORM = { name: '', code: '', basePriceCents: '', ltrDailyPriceCents: '', providerServiceCode: '', providerCostCents: '' };

export function AdminServicesClient({ initialData }: { initialData: PaginatedServices }) {
  const [services, setServices] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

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

  async function fetchList() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/services?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedServices = await res.json();
        setServices(data.items);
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
    const res = await fetch('/api/admin/providers?limit=50', { cache: 'no-store' });
    if (res.ok) {
      const data: { items: ActiveProvider[] } = await res.json();
      setProviders(data.items);
    }
  }

  function openEdit(service: AdminService) {
    setEditingId(service.id);
    setForm({
      name: service.name,
      code: service.code,
      basePriceCents: (service.basePriceCents / 100).toFixed(2),
      ltrDailyPriceCents: service.ltrDailyPriceCents ? (service.ltrDailyPriceCents / 100).toFixed(2) : '',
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
        ? { name: form.name, code: form.code, basePriceCents: Math.round(Number(form.basePriceCents) * 100), ltrDailyPriceCents }
        : {
            name: form.name,
            code: form.code,
            basePriceCents: Math.round(Number(form.basePriceCents) * 100),
            ltrDailyPriceCents,
            providerServiceCode: form.providerServiceCode,
            providerCostCents: Math.round(Number(form.providerCostCents) * 100),
            ...(selectedProviderId && { providerAccountId: selectedProviderId }),
          };

      const res = await fetch(editingId ? `/api/admin/services/${editingId}` : '/api/admin/services', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? `Could not ${editingId ? 'save' : 'create'} the service.`);
        return;
      }
      setModalOpen(false);
      fetchList();
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(service: AdminService) {
    await fetch(`/api/admin/services/${service.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !service.isActive }),
    });
    fetchList();
  }

  // A service with any rental history can't be deleted (real FK constraint,
  // not just a UI rule — see admin-services.service.ts) — the backend's
  // error message explains that and points at Disable instead, so it's
  // shown as-is rather than replaced with something generic.
  async function handleDelete(service: AdminService) {
    setDeleteError(null);
    const res = await fetch(`/api/admin/services/${service.id}`, { method: 'DELETE' });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      setDeleteError(data?.message ?? 'Could not delete this service.');
      return;
    }
    fetchList();
  }

  const manualProviderEntry = editingId === null && (catalogUnsupported !== null || selectedProviderId === '');
  const selectedCatalogEntry = catalog?.find((c) => c.providerServiceCode === selectedProviderServiceCode) ?? null;
  // A real catalog service has been picked — Name/Code/provider identity are
  // fully derived from it, so only the retail price (and optionally the
  // provider's own wholesale cost, when the catalog didn't report one)
  // still needs a manual, required input.
  const catalogPicked = editingId === null && selectedCatalogEntry !== null;

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader
        title="Services & Pricing"
        subtitle="Manage every service DiceSMS resells, its retail price, and provider mapping."
        action={
          <button
            onClick={openCreate}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <PlusIcon width={16} height={16} /> Add Service
          </button>
        }
      />

      <div className="mb-4 shrink-0">
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={handleSearchSubmit} onClear={handleClearSearch} placeholder="Search services..." />
      </div>

      {deleteError && (
        <p className="mb-2 shrink-0 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600">{deleteError}</p>
      )}

      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[760px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="pb-2 font-medium">Name</th>
                <th className="pb-2 font-medium">Code</th>
                <th className="pb-2 font-medium">Retail Price</th>
                <th className="pb-2 font-medium">LTR Price / day</th>
                <th className="pb-2 font-medium">Active</th>
                <th className="pb-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id} className="border-t border-slate-100">
                  <td className="py-2 text-slate-900">{s.name}</td>
                  <td className="py-2 font-mono text-slate-600">{s.code}</td>
                  <td className="py-2 text-slate-600">{formatPrice(s.basePriceCents)}</td>
                  <td className="py-2 text-slate-600">
                    {s.ltrDailyPriceCents ? formatPrice(s.ltrDailyPriceCents) : <span className="text-slate-300">—</span>}
                  </td>
                  <td className="py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        s.isActive ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {s.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">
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
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                      >
                        <EditIcon width={15} height={15} />
                      </button>
                      <button
                        onClick={() => handleDelete(s)}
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
          {services.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No services found.</p>}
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
        <Modal title={editingId ? 'Edit Service' : 'Add Service'} onClose={() => setModalOpen(false)} maxWidthClassName="max-w-xl">
          <form onSubmit={handleSave} className="space-y-4 text-sm">
            {!editingId && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">1. Provider</label>
                  <select
                    required
                    value={selectedProviderId}
                    onChange={(e) => handleProviderChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                  >
                    <option value="">Select a provider…</option>
                    {providers.map((p) => (
                      <option key={p.id} value={p.id} className="capitalize">
                        {p.providerName}
                      </option>
                    ))}
                  </select>
                </div>

                {catalogLoading && <p className="text-xs text-slate-400">Loading this provider&apos;s service list…</p>}

                {catalogUnsupported && <p className="text-xs text-amber-600">{catalogUnsupported}</p>}

                {catalog && (
                  <div>
                    <label className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-500">
                      2. Service (from {providers.find((p) => p.id === selectedProviderId)?.providerName}&apos;s {catalogIsDemo ? 'sample' : 'live'} catalog)
                      {catalogIsDemo && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                          Demo data
                        </span>
                      )}
                    </label>
                    {catalogIsDemo && (
                      <p className="mb-1.5 text-xs text-amber-600">
                        This provider has no real credentials configured yet, so these are sample services — real ones will show automatically once credentials are set.
                      </p>
                    )}
                    <select
                      required
                      value={selectedProviderServiceCode}
                      onChange={(e) => handleCatalogServiceChange(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                    >
                      <option value="">Select a service…</option>
                      {catalog.map((c) => (
                        <option key={c.providerServiceCode} value={c.providerServiceCode}>
                          {c.providerServiceCode}
                          {c.wholesaleCostCents !== undefined ? ` — ${formatPrice(c.wholesaleCostCents)} wholesale` : ''}
                          {` (~${c.shortTermAvailable} available)`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {catalogPicked && selectedCatalogEntry && (
                  <div className="space-y-1 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                    <p>
                      <span className="font-medium">Name:</span> {form.name}
                      <span className="mx-2 text-emerald-300">·</span>
                      <span className="font-medium">Code:</span> {form.code}
                      <span className="mx-2 text-emerald-300">·</span>
                      <span className="font-medium">Provider&apos;s code:</span> {form.providerServiceCode}
                    </p>
                    <p>
                      <span className="font-medium">Cost to us (wholesale):</span>{' '}
                      {selectedCatalogEntry.wholesaleCostCents !== undefined ? formatPrice(selectedCatalogEntry.wholesaleCostCents) : 'not reported — enter below'}
                    </p>
                    <p className="pt-1 text-emerald-600">All auto-filled from the provider — just set what YOU charge the customer below.</p>
                  </div>
                )}
              </div>
            )}

            {catalogPicked && selectedCatalogEntry?.wholesaleCostCents === undefined && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Cost to us — wholesale (USD, not reported by this provider)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={form.providerCostCents}
                  onChange={(e) => setForm({ ...form, providerCostCents: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                />
              </div>
            )}

            {(editingId !== null || !catalogPicked) && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Name</label>
                  <input
                    placeholder="e.g. WhatsApp"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">Code</label>
                  <input
                    placeholder="e.g. wa"
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                  />
                  {editingId && (
                    <p className="mt-1 text-xs text-amber-600">
                      This is the lookup key rentals and the legacy API use — changing it breaks anything already
                      referencing the old code.
                    </p>
                  )}
                </div>
                {!editingId && manualProviderEntry && (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">Provider&apos;s service code</label>
                      <input
                        placeholder="e.g. wa"
                        required
                        value={form.providerServiceCode}
                        onChange={(e) => setForm({ ...form, providerServiceCode: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-700">Cost to us — wholesale (USD)</label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={form.providerCostCents}
                        onChange={(e) => setForm({ ...form, providerCostCents: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                      />
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  What the customer pays (USD) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={form.basePriceCents}
                  onChange={(e) => setForm({ ...form, basePriceCents: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Long-term price per day (USD, optional)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.ltrDailyPriceCents}
                  onChange={(e) => setForm({ ...form, ltrDailyPriceCents: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                />
                <p className="mt-1 text-xs text-slate-400">Leave blank to keep long-term rental unavailable for this service.</p>
              </div>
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
    </div>
  );
}
