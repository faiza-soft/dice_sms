'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@/components/Modal';
import { TablePagination } from '@/components/TablePagination';
import { PlusIcon, PowerIcon, SearchIcon, XIcon } from '@/components/icons';
import { formatPrice } from '@/lib/format';

interface AdminService {
  id: string;
  name: string;
  code: string;
  basePriceCents: number;
  isActive: boolean;
}

interface PaginatedServices {
  items: AdminService[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

const EMPTY_FORM = { name: '', code: '', basePriceCents: '', providerServiceCode: '', providerCostCents: '' };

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
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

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

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/admin/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: form.name,
        code: form.code,
        basePriceCents: Math.round(Number(form.basePriceCents) * 100),
        providerServiceCode: form.providerServiceCode,
        providerCostCents: Math.round(Number(form.providerCostCents) * 100),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.message ?? 'Could not create the service.');
      return;
    }
    setForm(EMPTY_FORM);
    setModalOpen(false);
    fetchList();
  }

  async function toggleActive(service: AdminService) {
    await fetch(`/api/admin/services/${service.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !service.isActive }),
    });
    fetchList();
  }

  return (
    <div className="flex h-[calc(100vh-104px)] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 items-center justify-between">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative w-64">
            <input
              type="text"
              placeholder="Search services..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-3 pr-8 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <XIcon width={14} height={14} />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <SearchIcon width={14} height={14} /> Search
          </button>
        </form>
        <button
          onClick={() => {
            setForm(EMPTY_FORM);
            setError(null);
            setModalOpen(true);
          }}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
        >
          <PlusIcon width={14} height={14} /> Add Service
        </button>
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto">
        {loading && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/60">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-indigo-600" />
          </div>
        )}
        <table className="w-full text-sm">
          <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="pb-2 font-medium">Name</th>
              <th className="pb-2 font-medium">Code</th>
              <th className="pb-2 font-medium">Price</th>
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
                <td className="py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      s.isActive ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {s.isActive ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td className="py-2 text-right">
                  <button
                    onClick={() => toggleActive(s)}
                    title={s.isActive ? 'Disable' : 'Enable'}
                    aria-label={s.isActive ? 'Disable' : 'Enable'}
                    className={`rounded-lg p-1.5 hover:bg-slate-100 ${s.isActive ? 'text-slate-400 hover:text-rose-600' : 'text-slate-400 hover:text-emerald-600'}`}
                  >
                    <PowerIcon width={15} height={15} />
                  </button>
                </td>
              </tr>
            ))}
            {services.length === 0 && (
              <tr>
                <td colSpan={5} className="py-6 text-center text-sm text-slate-400">
                  No services found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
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
        <Modal title="Add Service" onClose={() => setModalOpen(false)}>
          <form onSubmit={handleCreate} className="grid grid-cols-2 gap-3 text-sm">
            <input
              placeholder="Name (e.g. WhatsApp)"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <input
              placeholder="Code (e.g. wa)"
              required
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <input
              placeholder="Retail price (USD)"
              type="number"
              step="0.01"
              required
              value={form.basePriceCents}
              onChange={(e) => setForm({ ...form, basePriceCents: e.target.value })}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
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
            <button
              type="submit"
              className="col-span-2 rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500"
            >
              Add Service
            </button>
            {error && <p className="col-span-2 text-sm text-rose-600">{error}</p>}
          </form>
        </Modal>
      )}
    </div>
  );
}
