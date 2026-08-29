'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@/components/Modal';
import { TablePagination } from '@/components/TablePagination';
import { PlusIcon, PowerIcon, SearchIcon, TrashIcon, XIcon } from '@/components/icons';

const ICON_OPTIONS = [
  'ShieldIcon',
  'HistoryIcon',
  'MessageSquareIcon',
  'WalletIcon',
  'CodeIcon',
  'LayersIcon',
  'UsersIcon',
  'TrendingUpIcon',
  'LockIcon',
];

interface Feature {
  id: string;
  icon: string;
  title: string;
  body: string;
  sortOrder: number;
  isActive: boolean;
}

interface PaginatedFeatures {
  items: Feature[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

const EMPTY_FORM = { icon: ICON_OPTIONS[0], title: '', body: '' };

export function AdminFeaturesClient({ initialData }: { initialData: PaginatedFeatures }) {
  const [items, setItems] = useState(initialData.items);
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
      const res = await fetch(`/api/admin/features?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedFeatures = await res.json();
        setItems(data.items);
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
    const res = await fetch('/api/admin/features', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.message ?? 'Could not add the feature.');
      return;
    }
    setForm(EMPTY_FORM);
    setModalOpen(false);
    fetchList();
  }

  async function toggleActive(item: Feature) {
    await fetch(`/api/admin/features/${item.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    fetchList();
  }

  async function handleDelete(item: Feature) {
    await fetch(`/api/admin/features/${item.id}`, { method: 'DELETE' });
    fetchList();
  }

  return (
    <div className="flex h-[calc(100vh-104px)] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 items-center justify-between">
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative w-64">
            <input
              type="text"
              placeholder="Search features..."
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
          <PlusIcon width={14} height={14} /> Add Feature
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
              <th className="pb-2 font-medium">Icon</th>
              <th className="pb-2 font-medium">Title</th>
              <th className="pb-2 font-medium">Active</th>
              <th className="pb-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-t border-slate-100">
                <td className="py-2 font-mono text-xs text-slate-500">{item.icon}</td>
                <td className="py-2 text-slate-900">{item.title}</td>
                <td className="py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      item.isActive ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {item.isActive ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td className="py-2 text-right whitespace-nowrap">
                  <button
                    onClick={() => toggleActive(item)}
                    title={item.isActive ? 'Disable' : 'Enable'}
                    aria-label={item.isActive ? 'Disable' : 'Enable'}
                    className={`rounded-lg p-1.5 hover:bg-slate-100 ${item.isActive ? 'text-slate-400 hover:text-rose-600' : 'text-slate-400 hover:text-emerald-600'}`}
                  >
                    <PowerIcon width={15} height={15} />
                  </button>
                  <button
                    onClick={() => handleDelete(item)}
                    title="Delete"
                    aria-label="Delete"
                    className="ml-1 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                  >
                    <TrashIcon width={15} height={15} />
                  </button>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={4} className="py-6 text-center text-sm text-slate-400">
                  No features found.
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
        <Modal title="Add Feature" onClose={() => setModalOpen(false)}>
          <form onSubmit={handleCreate} className="space-y-3 text-sm">
            <select
              value={form.icon}
              onChange={(e) => setForm({ ...form, icon: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            >
              {ICON_OPTIONS.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <input
              placeholder="Title"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <textarea
              placeholder="Body"
              required
              rows={3}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500">
              Add Feature
            </button>
            {error && <p className="text-sm text-rose-600">{error}</p>}
          </form>
        </Modal>
      )}
    </div>
  );
}
