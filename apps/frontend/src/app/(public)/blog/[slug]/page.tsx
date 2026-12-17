import Link from 'next/link';
import { notFound } from 'next/navigation';
import DOMPurify from 'isomorphic-dompurify';
import { Reveal } from '@/components/Reveal';
import { ArrowRightIcon } from '@/components/icons';
import { visitorHeaders } from '@/lib/visitorHeaders';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const visitor = await visitorHeaders();
  const res = await fetch(`${CORE_API_URL}/blog/${slug}`, { cache: 'no-store', headers: visitor }).catch(() => null);
  if (!res?.ok) notFound();

  const post = await res.json();
  const html = DOMPurify.sanitize(post.content);
  const publishedLabel = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : null;

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <section className="px-6 pb-10 pt-16 text-center sm:pt-20">
        <div className="mx-auto max-w-7xl">
          <Reveal>
            <Link href="/blog" className="text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400">
              ‹ Back to blog
            </Link>
            <div className="mt-3 text-sm text-slate-400 dark:text-slate-500">
              {publishedLabel && <span suppressHydrationWarning>{publishedLabel}</span>}
              {publishedLabel && post.authorName && <span aria-hidden="true"> • </span>}
              {post.authorName && <span>By {post.authorName}</span>}
            </div>
            <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-slate-900 sm:text-4xl dark:text-white">{post.title}</h1>
            <p className="mx-auto mt-4 max-w-xl text-slate-500 dark:text-slate-400">{post.excerpt}</p>
          </Reveal>
        </div>
      </section>

      <section className="px-6 pb-24">
        <Reveal className="mx-auto max-w-7xl" variant="scale">
          {post.coverImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.coverImageUrl}
              alt=""
              className="mb-10 aspect-[16/9] w-full rounded-2xl object-cover shadow-sm"
            />
          )}
          <div
            className="text-base leading-relaxed text-slate-600 [&_a]:text-indigo-600 [&_a]:underline [&_blockquote]:mt-5 [&_blockquote]:rounded-xl [&_blockquote]:border [&_blockquote]:border-indigo-100 [&_blockquote]:bg-indigo-50/60 [&_blockquote]:p-5 [&_blockquote]:text-slate-700 [&_code]:font-mono [&_code]:text-sm [&_h1]:mt-8 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-slate-900 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-slate-900 [&_h3]:mt-5 [&_h3]:font-semibold [&_h3]:text-slate-900 [&_hr]:mt-6 [&_hr]:border-slate-200 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-3 [&_pre]:mt-3 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-slate-50 [&_pre]:p-4 [&_ul]:list-disc [&_ul]:pl-5 first:[&_*]:mt-0 dark:text-slate-300 dark:[&_a]:text-indigo-400 dark:[&_blockquote]:border-indigo-500/20 dark:[&_blockquote]:bg-indigo-500/10 dark:[&_blockquote]:text-slate-300 dark:[&_h1]:text-white dark:[&_h2]:text-white dark:[&_h3]:text-white dark:[&_hr]:border-slate-700 dark:[&_pre]:bg-slate-900"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </Reveal>

        <Reveal className="mx-auto mt-16 max-w-7xl border-t border-slate-200 pt-8 text-center dark:border-slate-700">
          <p className="text-sm text-slate-500 dark:text-slate-400">Ready to try it yourself?</p>
          <Link
            href="/signup"
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-6 py-3 font-medium text-white shadow-md shadow-indigo-600/20 hover:bg-indigo-500"
          >
            Get a Number Now <ArrowRightIcon width={14} height={14} />
          </Link>
        </Reveal>
      </section>
    </div>
  );
}
