'use client';

import { useState } from 'react';
import { Modal } from '@/components/Modal';
import { TablePagination } from '@/components/TablePagination';
import { SearchInput } from '@/components/SearchInput';
import { LoadingOverlay } from '@/components/LoadingOverlay';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { usePaginatedList } from '@/hooks/usePaginatedList';
import { mutate } from '@/lib/mutate';
import { Paginated } from '@/lib/pagination';

interface ContactMessage {
  id: string;
  email: string;
  message: string;
  adminReply: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export function AdminContactMessagesClient({ initialData }: { initialData: Paginated<ContactMessage> }) {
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
  } = usePaginatedList<ContactMessage>('/api/admin/contact-messages', initialData);
  const [replyingTo, setReplyingTo] = useState<ContactMessage | null>(null);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openReply(item: ContactMessage) {
    setReplyingTo(item);
    setReply(item.adminReply ?? '');
    setError(null);
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!replyingTo) return;
    setSending(true);
    setError(null);
    try {
      await mutate(
        `/api/admin/contact-messages/${replyingTo.id}/reply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reply }),
        },
        { loading: 'Sending reply…', success: 'Reply sent.' },
      );
      setReplyingTo(null);
      fetchList({ silent: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the reply.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader
        title="Contact Messages"
        subtitle="Messages visitors sent from the public Contact page."
      />

      <div className="mb-4 shrink-0">
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={submitSearch} onClear={clearSearch} placeholder="Search by email or message..." />
      </div>

      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <p className="mb-1 shrink-0 text-xs text-slate-400 sm:hidden dark:text-slate-500">Swipe the table to see more →</p>
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[720px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-900 dark:text-slate-500">
              <tr>
                <th className="pb-2 font-medium">Email</th>
                <th className="pb-2 font-medium">Message</th>
                <th className="pb-2 font-medium">Received</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="py-2 text-slate-900 dark:text-slate-100">{item.email}</td>
                  <td className="max-w-xs truncate py-2 text-slate-600 dark:text-slate-400">{item.message}</td>
                  <td className="py-2 whitespace-nowrap text-slate-500 dark:text-slate-400">
                    {new Date(item.createdAt).toLocaleDateString(undefined, { month: 'short', day: '2-digit', year: 'numeric' })}
                  </td>
                  <td className="py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        item.repliedAt
                          ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400'
                          : 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400'
                      }`}
                    >
                      {item.repliedAt ? 'Replied' : 'New'}
                    </span>
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">
                    <button
                      onClick={() => openReply(item)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {item.repliedAt ? 'View / Reply Again' : 'Reply'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {items.length === 0 && <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">No messages yet.</p>}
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

      {replyingTo && (
        <Modal title={`Reply to ${replyingTo.email}`} onClose={() => setReplyingTo(null)}>
          <div className="space-y-3 text-sm">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {replyingTo.message}
            </div>
            {replyingTo.adminReply && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-700 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-400">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide">Already replied</p>
                {replyingTo.adminReply}
              </div>
            )}
            <form onSubmit={handleSend} className="space-y-3">
              <textarea
                placeholder="Your reply"
                required
                rows={5}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              {error && <p className="text-sm text-rose-600">{error}</p>}
              <button
                type="submit"
                disabled={sending}
                className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? 'Sending…' : 'Send Reply'}
              </button>
            </form>
          </div>
        </Modal>
      )}
    </div>
  );
}
