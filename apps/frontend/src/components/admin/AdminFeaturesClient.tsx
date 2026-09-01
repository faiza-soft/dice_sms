'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@/components/Modal';
import { TablePagination } from '@/components/TablePagination';
import { SearchInput } from '@/components/SearchInput';
import { LoadingOverlay } from '@/components/LoadingOverlay';
import { TabBar } from '@/components/TabBar';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { EditIcon, PlusIcon, TrashIcon } from '@/components/icons';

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

interface StatusCounts {
  all: number;
  active: number;
  disabled: number;
}

interface PaginatedFeatures {
  items: Feature[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
  statusCounts?: StatusCounts;
}

const EMPTY_FORM = { icon: ICON_OPTIONS[0], title: '', body: '' };
const EMPTY_COUNTS: StatusCounts = { all: 0, active: 0, disabled: 0 };
const TABS = [
  { key: '', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'disabled', label: 'Disabled' },
];

export function AdminFeaturesClient({ initialData }: { initialData: PaginatedFeatures }) {
  const [items, setItems] = useState(initialData.items);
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

  async function fetchList() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    if (statusTab) params.set('status', statusTab);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/features?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedFeatures = await res.json();
        setItems(data.items);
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

  function openEdit(item: Feature) {
    setEditingId(item.id);
    setForm({ icon: item.icon, title: item.title, body: item.body });
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(editingId ? `/api/admin/features/${editingId}` : '/api/admin/features', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? 'Could not save the feature.');
        return;
      }
      setModalOpen(false);
      fetchList();
    } finally {
      setSaving(false);
    }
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
          <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={handleSearchSubmit} onClear={handleClearSearch} placeholder="Search features..." />
          <button
            onClick={openCreate}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <PlusIcon width={16} height={16} /> Add Feature
          </button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto">
        {loading && <LoadingOverlay />}
        <table className="w-full min-w-[640px] text-sm">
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
                  <span className="inline-flex items-center gap-2">
                    <ToggleSwitch
                      checked={item.isActive}
                      onChange={() => toggleActive(item)}
                      label={item.isActive ? 'Disable' : 'Enable'}
                    />
                    <button
                      onClick={() => openEdit(item)}
                      title="Edit"
                      aria-label="Edit"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                    >
                      <EditIcon width={15} height={15} />
                    </button>
                    <button
                      onClick={() => handleDelete(item)}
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
        {items.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No features found.</p>}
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
        <Modal title={editingId ? 'Edit Feature' : 'Add Feature'} onClose={() => setModalOpen(false)}>
          <form onSubmit={handleSave} className="space-y-3 text-sm">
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
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Feature'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
