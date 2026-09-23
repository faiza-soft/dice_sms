'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Modal } from '@/components/Modal';
import { TablePagination } from '@/components/TablePagination';
import { SearchInput } from '@/components/SearchInput';
import { LoadingOverlay } from '@/components/LoadingOverlay';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { PlusIcon, TrashIcon } from '@/components/icons';
import { useCurrentRole } from '@/hooks/useCurrentRole';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { mutate } from '@/lib/mutate';
import { Paginated } from '@/lib/pagination';

interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  sortOrder: number;
  isActive: boolean;
}

const EMPTY_FORM = { category: '', question: '', answer: '' };

export function AdminFaqClient({ initialData }: { initialData: Paginated<FaqItem> }) {
  const role = useCurrentRole();
  const canMutate = role !== 'staff';
  const {
    items,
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
  } = usePaginatedList<FaqItem>('/api/admin/faq', initialData);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<FaqItem | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await mutate(
        '/api/admin/faq',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(form),
        },
        { loading: 'Adding FAQ item…', success: 'FAQ item added.' },
      );
      setForm(EMPTY_FORM);
      setModalOpen(false);
      fetchList({ silent: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the FAQ item.');
    }
  }

  async function toggleActive(item: FaqItem) {
    try {
      await mutate(
        `/api/admin/faq/${item.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: !item.isActive }),
        },
        {
          loading: item.isActive ? 'Disabling…' : 'Enabling…',
          success: item.isActive ? 'Disabled.' : 'Enabled.',
        },
      );
    } catch {
      return;
    }
    fetchList({ silent: true });
  }

  async function handleDelete(item: FaqItem) {
    setConfirmDelete(null);
    try {
      await mutate(
        `/api/admin/faq/${item.id}`,
        { method: 'DELETE' },
        { loading: 'Deleting…', success: 'FAQ item deleted.' },
      );
    } catch {
      return;
    }
    fetchList({ silent: true });
  }

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader
        title="FAQ"
        subtitle="Manage the questions and answers shown on the public FAQ page."
        action={
          canMutate && (
            <button
              onClick={() => {
                setForm(EMPTY_FORM);
                setError(null);
                setModalOpen(true);
              }}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              <PlusIcon width={16} height={16} /> Add FAQ Item
            </button>
          )
        }
      />

      <div className="mb-4 shrink-0">
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={submitSearch} onClear={clearSearch} placeholder="Search FAQ..." />
      </div>

      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[640px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Category</th>
                <th className="pb-2 font-medium">Question</th>
                <th className="pb-2 font-medium">Active</th>
                <th className="pb-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-t border-slate-100 align-top dark:border-slate-800">
                  <td className="py-2 text-slate-600 dark:text-slate-400">{item.category}</td>
                  <td className="py-2 max-w-md text-slate-900 dark:text-slate-100">{item.question}</td>
                  <td className="py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        item.isActive
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                          : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {item.isActive ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">
                    {canMutate ? (
                    <span className="inline-flex items-center gap-2">
                      <ToggleSwitch
                        checked={item.isActive}
                        onChange={() => toggleActive(item)}
                        label={item.isActive ? 'Disable' : 'Enable'}
                      />
                      <button
                        onClick={() => setConfirmDelete(item)}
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
          {items.length === 0 && <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No FAQ items found.</p>}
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
        <Modal title="Add FAQ Item" onClose={() => setModalOpen(false)}>
          <form onSubmit={handleCreate} className="space-y-3 text-sm">
            <input
              placeholder="Category (e.g. Billing)"
              required
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <input
              placeholder="Question"
              required
              value={form.question}
              onChange={(e) => setForm({ ...form, question: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <textarea
              placeholder="Answer"
              required
              rows={3}
              value={form.answer}
              onChange={(e) => setForm({ ...form, answer: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button type="submit" className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500">
              Add FAQ Item
            </button>
            {error && <p className="text-sm text-rose-600">{error}</p>}
          </form>
        </Modal>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete FAQ item?"
          message={
            <>
              Delete <span className="font-medium">{confirmDelete.question}</span>? This action cannot be undone.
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
