'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@/components/Modal';
import { TablePagination } from '@/components/TablePagination';
import { SearchInput } from '@/components/SearchInput';
import { LoadingOverlay } from '@/components/LoadingOverlay';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { EditIcon, PlusIcon, TrashIcon } from '@/components/icons';
import { RichTextEditor } from './RichTextEditor';

interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverImageUrl: string | null;
  category: string;
  authorName: string;
  authorRole: string;
  isPublished: boolean;
  publishedAt: string | null;
  createdAt: string;
}

interface PaginatedBlog {
  items: BlogPost[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
}

const EMPTY_FORM = {
  title: '',
  excerpt: '',
  content: '',
  coverImageUrl: '',
  category: 'Announcement',
  authorName: 'Platform Operations',
  authorRole: 'Team',
};

export function AdminBlogClient({ initialData }: { initialData: PaginatedBlog }) {
  const [posts, setPosts] = useState(initialData.items);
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

  async function fetchList() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/blog?${params.toString()}`, { cache: 'no-store' });
      if (res.ok) {
        const data: PaginatedBlog = await res.json();
        setPosts(data.items);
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

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setModalOpen(true);
  }

  function openEdit(post: BlogPost) {
    setEditingId(post.id);
    setForm({
      title: post.title,
      excerpt: post.excerpt,
      content: post.content,
      coverImageUrl: post.coverImageUrl ?? '',
      category: post.category,
      authorName: post.authorName,
      authorRole: post.authorRole,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      // coverImageUrl is validated as a URL server-side when present — an
      // empty string isn't a valid URL, so omit it entirely rather than
      // sending "".
      const { coverImageUrl, ...rest } = form;
      const body = { ...rest, ...(coverImageUrl && { coverImageUrl }) };

      const res = await fetch(editingId ? `/api/admin/blog/${editingId}` : '/api/admin/blog', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? 'Could not save the post.');
        return;
      }
      setModalOpen(false);
      fetchList();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(post: BlogPost) {
    await fetch(`/api/admin/blog/${post.id}`, { method: 'DELETE' });
    fetchList();
  }

  async function togglePublished(post: BlogPost) {
    await fetch(`/api/admin/blog/${post.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isPublished: !post.isPublished }),
    });
    fetchList();
  }

  return (
    <div className="flex h-full flex-col">
      <DashboardPageHeader
        title="Blog"
        subtitle="Manage posts shown on the public blog and the in-app News page."
        action={
          <button
            onClick={openCreate}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <PlusIcon width={16} height={16} /> Add Post
          </button>
        }
      />

      <div className="mb-4 shrink-0">
        <SearchInput value={searchInput} onChange={setSearchInput} onSubmit={handleSearchSubmit} onClear={handleClearSearch} placeholder="Search posts..." />
      </div>

      <div className="flex h-full min-h-0 flex-1 flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="relative min-h-0 flex-1 overflow-auto">
          {loading && <LoadingOverlay />}
          <table className="w-full min-w-[720px] text-sm">
            <thead className="sticky top-0 z-10 bg-white text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="pb-2 font-medium">Title</th>
                <th className="pb-2 font-medium">Slug</th>
                <th className="pb-2 font-medium">Status</th>
                <th className="pb-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {posts.map((post) => (
                <tr key={post.id} className="border-t border-slate-100">
                  <td className="py-2 text-slate-900">{post.title}</td>
                  <td className="py-2 font-mono text-xs text-slate-500">{post.slug}</td>
                  <td className="py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        post.isPublished ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {post.isPublished ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-2 text-right whitespace-nowrap">
                    <span className="inline-flex items-center gap-2">
                      <ToggleSwitch
                        checked={post.isPublished}
                        onChange={() => togglePublished(post)}
                        label={post.isPublished ? 'Deactivate' : 'Activate'}
                      />
                      <button
                        onClick={() => openEdit(post)}
                        title="Edit"
                        aria-label="Edit"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600"
                      >
                        <EditIcon width={15} height={15} />
                      </button>
                      <button
                        onClick={() => handleDelete(post)}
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
          {posts.length === 0 && <p className="py-8 text-center text-sm text-slate-400">No posts found.</p>}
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
        <Modal title={editingId ? 'Edit Post' : 'New Post'} onClose={() => setModalOpen(false)}>
          <form onSubmit={handleSave} className="space-y-3 text-sm">
            <input
              placeholder="Title"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <input
              placeholder="Cover image URL (optional)"
              type="url"
              value={form.coverImageUrl}
              onChange={(e) => setForm({ ...form, coverImageUrl: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <input
              placeholder="Category"
              required
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <div className="flex gap-3">
              <input
                placeholder="Author name"
                required
                value={form.authorName}
                onChange={(e) => setForm({ ...form, authorName: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
              />
              <input
                placeholder="Author role"
                required
                value={form.authorRole}
                onChange={(e) => setForm({ ...form, authorRole: e.target.value })}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
              />
            </div>
            <textarea
              placeholder="Short excerpt (shown on the blog list page)"
              required
              rows={2}
              value={form.excerpt}
              onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-900"
            />
            <div>
              <label className="mb-1 block text-sm text-slate-600">Content</label>
              <RichTextEditor value={form.content} onChange={(html) => setForm((f) => ({ ...f, content: html }))} />
            </div>
            {!editingId && (
              <p className="text-xs text-slate-400">
                The URL slug is generated automatically from the title, and the post goes live immediately — use the
                on/off button in the table to take it down later.
              </p>
            )}
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Publish Post'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
