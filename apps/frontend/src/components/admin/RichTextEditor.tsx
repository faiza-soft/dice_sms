'use client';

import { useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import { CodeIcon, LinkIcon, type IconProps } from '@/components/icons';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Scoped to this toolbar only — generic enough to earn a slot in the shared icon set, but nothing else in the app needs them yet. */
function iconBase(props: IconProps) {
  return {
    width: 16,
    height: 16,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    ...props,
  };
}

function BulletListIcon(props: IconProps) {
  return (
    <svg {...iconBase(props)}>
      <circle cx="4.5" cy="6" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="12" r="1.3" fill="currentColor" stroke="none" />
      <circle cx="4.5" cy="18" r="1.3" fill="currentColor" stroke="none" />
      <path d="M9 6h11M9 12h11M9 18h11" />
    </svg>
  );
}

function OrderedListIcon(props: IconProps) {
  return (
    <svg {...iconBase(props)}>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <text x="2" y="8" fontSize="6" fill="currentColor" stroke="none">1</text>
      <text x="2" y="14" fontSize="6" fill="currentColor" stroke="none">2</text>
      <text x="2" y="20" fontSize="6" fill="currentColor" stroke="none">3</text>
    </svg>
  );
}

function QuoteIcon(props: IconProps) {
  return (
    <svg {...iconBase(props)}>
      <path d="M7 7c-2 0-3.5 1.5-3.5 4S5 15 7 15M7 7v4.5M7 7c1 0 2 .5 2 2" />
      <path d="M16 7c-2 0-3.5 1.5-3.5 4s1.5 4 3.5 4M16 7v4.5M16 7c1 0 2 .5 2 2" />
    </svg>
  );
}

function DividerIcon(props: IconProps) {
  return (
    <svg {...iconBase(props)}>
      <path d="M4 12h16" />
    </svg>
  );
}

function ImageIcon(props: IconProps) {
  return (
    <svg {...iconBase(props)}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="m4 17 5-5 3.5 3.5L17 11l4 4" />
    </svg>
  );
}

function ToolbarDivider() {
  return <span className="mx-1 h-5 w-px shrink-0 self-center bg-slate-200 dark:bg-slate-700" />;
}

export function RichTextEditor({ value, onChange }: { value: string; onChange: (html: string) => void }) {
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const editor = useEditor({
    extensions: [
      StarterKit,
      Link.configure({ openOnClick: false }),
      Image,
      Placeholder.configure({ placeholder: 'Start writing your story…' }),
    ],
    content: value,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class:
          'prose-like h-[260px] overflow-y-auto px-4 py-3.5 text-sm leading-relaxed text-slate-900 focus:outline-none dark:text-slate-100 [&_p]:mb-3 [&_p:last-child]:mb-0 [&_h1]:mt-5 [&_h1]:mb-2 [&_h1]:text-xl [&_h1]:font-bold [&_h2]:mt-4 [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_h3]:text-base [&_h3]:font-semibold [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:mb-1 [&_a]:text-indigo-600 [&_a]:underline dark:[&_a]:text-indigo-400 [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-indigo-300 [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-slate-500 dark:[&_blockquote]:border-indigo-500/40 dark:[&_blockquote]:text-slate-400 [&_pre]:my-3 [&_pre]:rounded-lg [&_pre]:bg-slate-900 [&_pre]:p-3 [&_pre]:text-slate-100 [&_pre]:overflow-x-auto [&_code]:font-mono [&_code]:text-xs [&_hr]:my-5 [&_hr]:border-slate-200 dark:[&_hr]:border-slate-700 [&_img]:my-3 [&_img]:max-w-full [&_img]:rounded-lg [&_.is-editor-empty:first-child::before]:pointer-events-none [&_.is-editor-empty:first-child::before]:float-left [&_.is-editor-empty:first-child::before]:h-0 [&_.is-editor-empty:first-child::before]:text-slate-400 [&_.is-editor-empty:first-child::before]:content-[attr(data-placeholder)] dark:[&_.is-editor-empty:first-child::before]:text-slate-500',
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
    return `flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors ${
      active
        ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400'
        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200'
    }`;
  }

  return (
    <div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50/80 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800/60">
          <button
            type="button"
            title="Bold"
            onClick={() => editor.chain().focus().toggleBold().run()}
            className={toolbarBtn(editor.isActive('bold'))}
          >
            <span className="text-[13px] font-bold">B</span>
          </button>
          <button
            type="button"
            title="Italic"
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className={toolbarBtn(editor.isActive('italic'))}
          >
            <span className="text-[13px] italic">I</span>
          </button>

          <ToolbarDivider />

          <button
            type="button"
            title="Heading 1"
            onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
            className={toolbarBtn(editor.isActive('heading', { level: 1 }))}
          >
            <span className="text-[11px] font-bold">H1</span>
          </button>
          <button
            type="button"
            title="Heading 2"
            onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
            className={toolbarBtn(editor.isActive('heading', { level: 2 }))}
          >
            <span className="text-[11px] font-bold">H2</span>
          </button>
          <button
            type="button"
            title="Heading 3"
            onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
            className={toolbarBtn(editor.isActive('heading', { level: 3 }))}
          >
            <span className="text-[11px] font-bold">H3</span>
          </button>

          <ToolbarDivider />

          <button
            type="button"
            title="Bullet list"
            onClick={() => editor.chain().focus().toggleBulletList().run()}
            className={toolbarBtn(editor.isActive('bulletList'))}
          >
            <BulletListIcon />
          </button>
          <button
            type="button"
            title="Numbered list"
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
            className={toolbarBtn(editor.isActive('orderedList'))}
          >
            <OrderedListIcon />
          </button>

          <ToolbarDivider />

          <button
            type="button"
            title="Quote"
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
            className={toolbarBtn(editor.isActive('blockquote'))}
          >
            <QuoteIcon />
          </button>
          <button
            type="button"
            title="Code block"
            onClick={() => editor.chain().focus().toggleCodeBlock().run()}
            className={toolbarBtn(editor.isActive('codeBlock'))}
          >
            <CodeIcon width={16} height={16} />
          </button>
          <button
            type="button"
            title="Divider"
            onClick={() => editor.chain().focus().setHorizontalRule().run()}
            className={toolbarBtn(false)}
          >
            <DividerIcon />
          </button>

          <ToolbarDivider />

          <button
            type="button"
            title="Link"
            onClick={() => {
              const url = window.prompt('Link URL');
              if (url) editor.chain().focus().setLink({ href: url }).run();
            }}
            className={toolbarBtn(editor.isActive('link'))}
          >
            <LinkIcon width={16} height={16} />
          </button>
          <button
            type="button"
            title={uploadingImage ? 'Uploading…' : 'Image'}
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingImage}
            className={`${toolbarBtn(false)} disabled:opacity-50`}
          >
            <ImageIcon className={uploadingImage ? 'animate-pulse' : undefined} />
          </button>
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageFileChange} className="hidden" />
        </div>
        <EditorContent editor={editor} />
      </div>
      {imageError && <p className="mt-1.5 text-[11px] text-rose-600">{imageError}</p>}
      <p className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500">
        Markdown shortcuts work too — type &quot;# &quot;, &quot;## &quot;, &quot;- &quot;, &quot;1. &quot;, &quot;&gt; &quot;,
        or wrap text in **bold**/*italic* as you type, Notion-style.
      </p>
    </div>
  );
}
