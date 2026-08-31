'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@/components/Modal';
import { TablePagination } from '@/components/TablePagination';
import { SearchInput } from '@/components/SearchInput';
import { LoadingOverlay } from '@/components/LoadingOverlay';
import { TabBar } from '@/components/TabBar';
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

interface StatusCounts {
  all: number;
  active: number;
  disabled: number;
}

interface PaginatedServices {
  items: AdminService[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
  statusCounts?: StatusCounts;
}

const EMPTY_FORM = { name: '', code: '', basePriceCents: '', ltrDailyPriceCents: '', providerServiceCode: '', providerCostCents: '' };
const EMPTY_COUNTS: StatusCounts = { all: 0, active: 0, disabled: 0 };
const TABS = [
  { key: '', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'disabled', label: 'Disabled' },
];

export function AdminServicesClient({ initialData }: { initialData: PaginatedServices }) {
  const [services, setServices] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusTab, setStatusTab] = useState('');
  const [counts, setCounts] = useState<StatusCounts>(initialData.statusCounts ?? EMPTY_COUNTS);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function fetchList() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    if (statusTab) params.set('status', statusTab);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/services?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedServices = await res.json();
        setServices(data.items);
        setTotal(data.total);
        setPageCount(data.pageCount);
        if (data.statusCounts) setCounts(data.statusCounts);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, limit, search, statusTab]);

  function handleTabChange(key: string) {
    setStatusTab(key);
    setPage(1);
  }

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

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setModalOpen(true);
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

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-3">
        <TabBar
          tabs={[
            { ...TABS[0], count: counts.all },
            { ...TABS[1], count: counts.active },
            { ...TABS[2], count: counts.disabled },
          ]}
          active={statusTab}
          onChange={handleTabChange}
        />
        <div className="flex items-center gap-2">
          <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={handleSearchSubmit} onClear={handleClearSearch} placeholder="Search services..." />
          <button
            onClick={openCreate}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <PlusIcon width={16} height={16} /> Add Service
          </button>
        </div>
      </div>

      {deleteError && (
        <p className="mb-2 shrink-0 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600">{deleteError}</p>
      )}

      <div className="relative min-h-0 flex-1 overflow-auto">
        {loading && <LoadingOverlay />}
        <table className="w-full min-w-[760px] text-sm">
          <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="pb-2 font-medium">Name</th>
              <th className="pb-2 font-medium">Code</th>
              <th className="pb-2 font-medium">Price</th>
              <th className="pb-2 font-medium">LTR / day</th>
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

      {modalOpen && (
        <Modal title={editingId ? 'Edit Service' : 'Add Service'} onClose={() => setModalOpen(false)}>
          <form onSubmit={handleSave} className="grid grid-cols-2 gap-3 text-sm">
            <input
              placeholder="Name (e.g. WhatsApp)"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <div>
              <input
                placeholder="Code (e.g. wa)"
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
            <input
              placeholder="Retail price (USD)"
              type="number"
              step="0.01"
              required
              value={form.basePriceCents}
              onChange={(e) => setForm({ ...form, basePriceCents: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <div>
              <input
                placeholder="LTR daily price (USD, optional)"
                type="number"
                step="0.01"
                min="0"
                value={form.ltrDailyPriceCents}
                onChange={(e) => setForm({ ...form, ltrDailyPriceCents: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
              />
              <p className="mt-1 text-xs text-slate-400">Leave blank to keep long-term rental unavailable for this service.</p>
            </div>
            {!editingId && (
              <>
                <input
                  placeholder="Provider's native service code"
                  required
                  value={form.providerServiceCode}
                  onChange={(e) => setForm({ ...form, providerServiceCode: e.target.value })}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                />
                <input
                  placeholder="Provider wholesale cost (USD)"
                  type="number"
                  step="0.01"
                  required
                  value={form.providerCostCents}
                  onChange={(e) => setForm({ ...form, providerCostCents: e.target.value })}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
                />
              </>
            )}
            <button
              type="submit"
              disabled={saving}
              className="col-span-2 rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Service'}
            </button>
            {error && <p className="col-span-2 text-sm text-rose-600">{error}</p>}
          </form>
        </Modal>
      )}
    </div>
  );
}
