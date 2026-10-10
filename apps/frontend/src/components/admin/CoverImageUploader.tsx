'use client';

import { useRef, useState } from 'react';
import { XIcon } from '@/components/icons';

const MAX_BYTES = 5 * 1024 * 1024;

/** File-upload replacement for the blog post modal's old "Cover image URL" text input — uploads straight to Cloudinary via the same backend endpoint the content editor's inline image button uses. Click-to-browse, drag-and-drop, click-the-image-to-replace, and remove are all backed by the same uploadFile()/onChange() pair. */
export function CoverImageUploader({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function uploadFile(file: File) {
    setError(null);
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('Image must be 5 MB or smaller.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setUploading(true);
    try {
      const res = await fetch('/api/admin/blog/upload-image', { method: 'POST', body: formData });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.message ?? 'Could not upload image right now.');
        return;
      }
      onChange(data.url);
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setUploading(false);
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // lets picking the same file again re-trigger onChange
    if (file) void uploadFile(file);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    if (!uploading) setDragging(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && !uploading) void uploadFile(file);
  }

  return (
    <div>
      <label className="mb-1 block text-sm text-slate-600 dark:text-slate-400">Cover image (optional)</label>
      {value ? (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`group relative overflow-hidden rounded-lg border transition-colors ${
            dragging ? 'border-indigo-400 dark:border-indigo-500' : 'border-slate-200 dark:border-slate-700'
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="Cover" className="h-32 w-full object-cover" />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className={`absolute inset-0 flex items-center justify-center bg-slate-900/0 text-xs font-medium text-transparent transition-colors ${
              dragging ? 'bg-slate-900/50 text-white' : 'group-hover:bg-slate-900/40 group-hover:text-white'
            }`}
          >
            {uploading ? 'Uploading…' : dragging ? 'Drop to replace' : 'Click or drop an image to replace'}
          </button>
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Remove cover image"
            className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/60 text-white hover:bg-slate-900/80"
          >
            <XIcon width={13} height={13} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          disabled={uploading}
          className={`flex h-24 w-full items-center justify-center rounded-lg border border-dashed text-xs font-medium transition-colors disabled:opacity-50 ${
            dragging
              ? 'border-indigo-400 bg-indigo-50 text-indigo-600 dark:border-indigo-500 dark:bg-indigo-500/10 dark:text-indigo-400'
              : 'border-slate-300 text-slate-500 hover:border-indigo-400 hover:text-indigo-600 dark:border-slate-600 dark:text-slate-400 dark:hover:border-indigo-500 dark:hover:text-indigo-400'
          }`}
        >
          {uploading ? 'Uploading…' : dragging ? 'Drop image here' : 'Click or drag & drop a cover image'}
        </button>
      )}
      <input ref={inputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
    </div>
  );
}
