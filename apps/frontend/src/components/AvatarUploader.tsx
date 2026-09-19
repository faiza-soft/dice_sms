'use client';

import { useRef, useState } from 'react';
import { CameraIcon, UserCircleIcon } from './icons';

const MAX_BYTES = 5 * 1024 * 1024;

export function AvatarUploader({ email, initialAvatarUrl }: { email: string; initialAvatarUrl: string | null }) {
  const [avatarUrl, setAvatarUrl] = useState(initialAvatarUrl);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // lets picking the same file again re-trigger onChange
    if (!file) return;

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
      const res = await fetch('/api/me/avatar', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? 'Could not upload photo right now.');
        return;
      }
      setAvatarUrl(data.avatarUrl);
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        {avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt={email} width={80} height={80} className="h-20 w-20 rounded-full object-cover" />
        ) : (
          <span className="flex h-20 w-20 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
            <UserCircleIcon width={40} height={40} />
          </span>
        )}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          aria-label="Change profile photo"
          className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
        >
          <CameraIcon width={14} height={14} />
        </button>
        <input ref={inputRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
      </div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className="mt-2 text-xs font-medium text-indigo-600 hover:underline disabled:opacity-50"
      >
        {uploading ? 'Uploading…' : 'Upload Photo'}
      </button>
      {error && <p className="mt-1 max-w-[200px] text-center text-xs text-rose-600">{error}</p>}
    </div>
  );
}
