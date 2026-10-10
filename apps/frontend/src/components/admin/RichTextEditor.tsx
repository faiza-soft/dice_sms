'use client';

import { useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function RichTextEditor({ value, onChange }: { value: string; onChange: (html: string) => void }) {
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [StarterKit, Link.configure({ openOnClick: false }), Image],
    content: value,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class:
          'prose-like min-h-[200px] rounded-b-lg border border-t-0 border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:text-base [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-indigo-600 [&_a]:underline dark:[&_a]:text-indigo-400 [&_blockquote]:border-l-2 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_blockquote]:text-slate-500 dark:[&_blockquote]:border-slate-600 dark:[&_blockquote]:text-slate-400 [&_pre]:rounded-lg [&_pre]:bg-slate-900 [&_pre]:p-3 [&_pre]:text-slate-100 [&_pre]:overflow-x-auto [&_code]:font-mono [&_code]:text-xs [&_hr]:my-4 [&_hr]:border-slate-200 dark:[&_hr]:border-slate-700 [&_img]:my-2 [&_img]:max-w-full [&_img]:rounded-lg',
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getHTML()),
  });

  async function handleImageFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // lets picking the same file again re-trigger onChange
    if (!file || !editor) return;

    setImageError(null);
    if (!file.type.startsWith('image/')) {
      setImageError('Please choose an image file.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setImageError('Image must be 5 MB or smaller.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setUploadingImage(true);
    try {
      const res = await fetch('/api/admin/blog/upload-image', { method: 'POST', body: formData });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setImageError(data.message ?? 'Could not upload image right now.');
        return;
      }
      editor.chain().focus().setImage({ src: data.url }).run();
    } catch {
      setImageError('Could not reach the server. Please try again.');
    } finally {
      setUploadingImage(false);
    }
  }

  if (!editor) return null;

  function toolbarBtn(active: boolean) {
    return `rounded px-2 py-1 text-xs font-medium ${
      active ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700'
    }`;
  }

  return (
    <div>
      <div className="flex flex-wrap gap-1 rounded-t-lg border border-slate-200 bg-slate-50 p-1.5 dark:border-slate-700 dark:bg-slate-800">
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={toolbarBtn(editor.isActive('bold'))}
        >
          Bold
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={toolbarBtn(editor.isActive('italic'))}
        >
          Italic
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
          className={toolbarBtn(editor.isActive('heading', { level: 1 }))}
        >
          H1
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
          className={toolbarBtn(editor.isActive('heading', { level: 2 }))}
        >
          H2
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
          className={toolbarBtn(editor.isActive('heading', { level: 3 }))}
        >
          H3
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={toolbarBtn(editor.isActive('bulletList'))}
        >
          • List
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          className={toolbarBtn(editor.isActive('orderedList'))}
        >
          1. List
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          className={toolbarBtn(editor.isActive('blockquote'))}
        >
          Quote
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          className={toolbarBtn(editor.isActive('codeBlock'))}
        >
          Code
        </button>
        <button
          type="button"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          className={toolbarBtn(false)}
        >
          Divider
        </button>
        <button
          type="button"
          onClick={() => {
            const url = window.prompt('Link URL');
            if (url) editor.chain().focus().setLink({ href: url }).run();
          }}
          className={toolbarBtn(editor.isActive('link'))}
        >
          Link
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadingImage}
          className={toolbarBtn(false)}
        >
          {uploadingImage ? 'Uploading…' : 'Image'}
        </button>
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageFileChange} className="hidden" />
      </div>
      <p className="border-x border-slate-200 bg-slate-50/60 px-3 py-1 text-[11px] text-slate-400 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-500">
        Markdown shortcuts work too — type &quot;# &quot;, &quot;## &quot;, &quot;- &quot;, &quot;1. &quot;, &quot;&gt; &quot;,
        or wrap text in **bold**/*italic* as you type, Notion-style.
      </p>
      {imageError && (
        <p className="border-x border-slate-200 px-3 py-1 text-[11px] text-rose-600 dark:border-slate-700">{imageError}</p>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
