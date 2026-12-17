import Link from 'next/link';
import { notFound } from 'next/navigation';
import DOMPurify from 'isomorphic-dompurify';
import { ShareLinkButton } from '@/components/ShareLinkButton';
import { CalendarIcon, ClockIcon } from '@/components/icons';
import { categoryColor } from '@/lib/categoryColor';
import { visitorHeaders } from '@/lib/visitorHeaders';

interface BlogPost {
  title: string;
  content: string;
  coverImageUrl: string | null;
  category: string;
  /** Null when the post's author has no fullName set (or their account was deleted) — no fallback is shown for it. */
  authorName: string | null;
  authorRole: string;
  publishedAt: string | null;
  readMinutes: number;
}

interface RelatedPost {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImageUrl: string | null;
  publishedAt: string;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export default async function NewsDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const visitor = await visitorHeaders();
  const [postRes, relatedRes] = await Promise.all([
    fetch(`${CORE_API_URL}/blog/${slug}`, { cache: 'no-store', headers: visitor }).catch(() => null),
    fetch(`${CORE_API_URL}/blog/${slug}/related`, { cache: 'no-store', headers: visitor }).catch(() => null),
  ]);
  if (!postRes?.ok) notFound();

  const post: BlogPost = await postRes.json();
  const related: RelatedPost[] = relatedRes?.ok ? await relatedRes.json() : [];
  const html = DOMPurify.sanitize(post.content);
  const publishedLabel = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : null;
  const color = categoryColor(post.category);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <Link href="/news" className="flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
          ← Back to all updates
        </Link>
        <ShareLinkButton />
      </div>

      <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${color.bg} ${color.text}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${color.dot}`} />
          {post.category}
        </span>

        <h1 className="mt-3 text-2xl font-bold leading-tight text-slate-900 dark:text-slate-100 sm:text-3xl">{post.title}</h1>

        <div className="mt-4 flex flex-wrap items-center gap-4 border-b border-slate-100 pb-4 text-xs text-slate-400 dark:border-slate-800 dark:text-slate-500">
          {post.authorName && (
            <span className="flex items-center gap-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                {post.authorName.charAt(0)}
              </span>
              <span className="flex flex-col leading-tight">
                <span className="font-medium text-slate-600 dark:text-slate-300">{post.authorName}</span>
                <span className="text-slate-400 dark:text-slate-500">{post.authorRole}</span>
              </span>
            </span>
          )}
          {publishedLabel && (
            <span className="flex items-center gap-1.5">
              <CalendarIcon width={13} height={13} /> {publishedLabel}
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <ClockIcon width={13} height={13} /> {post.readMinutes} min read
          </span>
        </div>

        {post.coverImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.coverImageUrl} alt="" className="mt-6 w-full rounded-2xl object-cover" />
        )}

        <div
          className="mt-6 text-base leading-relaxed text-slate-700 dark:text-slate-300 [&_a]:text-indigo-600 dark:[&_a]:text-indigo-400 [&_a]:underline [&_blockquote]:mt-3 [&_blockquote]:border-l-2 [&_blockquote]:border-indigo-300 dark:[&_blockquote]:border-indigo-500/40 [&_blockquote]:pl-4 [&_blockquote]:text-slate-500 dark:[&_blockquote]:text-slate-400 [&_code]:font-mono [&_code]:text-sm [&_h1]:mt-6 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-slate-900 dark:[&_h1]:text-slate-100 [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-slate-900 dark:[&_h2]:text-slate-100 [&_h3]:mt-4 [&_h3]:font-semibold [&_h3]:text-slate-900 dark:[&_h3]:text-slate-100 [&_hr]:mt-6 [&_hr]:border-slate-200 dark:[&_hr]:border-slate-800 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-3 [&_pre]:mt-3 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-slate-50 dark:[&_pre]:bg-slate-800 [&_pre]:p-4 [&_ul]:list-disc [&_ul]:pl-5 first:[&_*]:mt-0"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </article>

      {related.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-slate-100">More Platform Updates</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {related.map((r) => (
              <Link
                key={r.id}
                href={`/news/${r.slug}`}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-colors hover:border-indigo-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/40"
              >
                <span className="text-xs text-slate-400 dark:text-slate-500">
                  {new Date(r.publishedAt).toLocaleDateString(undefined, { month: 'short', day: '2-digit', year: 'numeric' })}
                </span>
                <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">{r.title}</h3>
                <p className="mt-1 flex-1 text-xs text-slate-500 dark:text-slate-400">{r.excerpt}</p>
                <span className="mt-3 text-xs font-medium text-indigo-600 dark:text-indigo-400">Read More →</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
