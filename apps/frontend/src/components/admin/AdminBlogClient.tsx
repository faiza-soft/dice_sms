'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@/components/Modal';
import { TablePagination } from '@/components/TablePagination';
import { PlusIcon, SearchIcon } from '@/components/icons';
import { RichTextEditor } from './RichTextEditor';

interface BlogPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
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

const EMPTY_FORM = { slug: '', title: '', excerpt: '', content: '', isPublished: false };

export function AdminBlogClient({ initialData }: { initialData: PaginatedBlog }) {
  const [posts, setPosts] = useState(initialData.items);
  const [total, setTotal] = useState(initialData.total);
  const [pageCount, setPageCount] = useState(initialData.pageCount);
  const [page, setPage] = useState(initialData.page);
  const [limit, setLimit] = useState(initialData.limit);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    fetch(`/api/admin/blog?${params.toString()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaginatedBlog | null) => {
        if (!data) return;
        setPosts(data.items);
        setTotal(data.total);
        setPageCount(data.pageCount);
      });
  }, [page, limit, search]);

  async function refresh() {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (search) params.set('search', search);
    const res = await fetch(`/api/admin/blog?${params.toString()}`, { cache: 'no-store' });
    if (res.ok) {
      const data: PaginatedBlog = await res.json();
      setPosts(data.items);
      setTotal(data.total);
      setPageCount(data.pageCount);
    }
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
      slug: post.slug,
      title: post.title,
      excerpt: post.excerpt,
      content: post.content,
      isPublished: post.isPublished,
    });
    setError(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(editingId ? `/api/admin/blog/${editingId}` : '/api/admin/blog', {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? 'Could not save the post.');
        return;
      }
      setModalOpen(false);
      refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(post: BlogPost) {
    await fetch(`/api/admin/blog/${post.id}`, { method: 'DELETE' });
    refresh();
  }

  return (
    <div className="flex h-[calc(100vh-104px)] flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex shrink-0 items-center justify-between">
        <h2 className="text-sm font-semibold text-slate-900">Blog Posts</h2>
        <div className="flex items-center gap-3">
          <div className="relative w-64">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" width={14} height={14} />
            <input
              type="text"
              placeholder="Search posts..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>
          <button
            onClick={openCreate}
            className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            <PlusIcon width={14} height={14} /> Add Post
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-sm">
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
                    {post.isPublished ? 'Published' : 'Draft'}
                  </span>
                </td>
                <td className="py-2 text-right whitespace-nowrap">
                  <button onClick={() => openEdit(post)} className="text-xs font-medium text-indigo-600 hover:underline">
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(post)}
                    className="ml-3 text-xs font-medium text-slate-400 hover:text-rose-600"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {posts.length === 0 && (
              <tr>
                <td colSpan={4} className="py-6 text-center text-sm text-slate-400">
                  No posts found.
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
              placeholder="slug-in-kebab-case"
              required
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-slate-900"
            />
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
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
                className="h-4 w-4 rounded border-slate-300"
              />
              Published
            </label>
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Create Post'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
