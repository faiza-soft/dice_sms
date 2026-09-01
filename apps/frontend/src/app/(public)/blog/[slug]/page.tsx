import Link from 'next/link';
import { notFound } from 'next/navigation';
import DOMPurify from 'isomorphic-dompurify';
import { Reveal } from '@/components/Reveal';
import { ClockIcon, ArrowRightIcon } from '@/components/icons';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

/** ~200 wpm against rendered word count — a rough, consistent estimate, same formula as the list page's excerpt-based one. */
function readTime(text: string): number {
  const words = text.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const res = await fetch(`${CORE_API_URL}/blog/${slug}`, { cache: 'no-store' });
  if (!res.ok) notFound();

  const post = await res.json();
  const html = DOMPurify.sanitize(post.content);
  const publishedLabel = post.publishedAt
    ? new Date(post.publishedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : null;

  return (
    <>
      <section className="relative overflow-hidden px-6 pb-10 pt-20 sm:pt-24">
        <div
          aria-hidden="true"
          className="absolute -top-24 left-1/2 -z-10 h-72 w-[42rem] -translate-x-1/2 rounded-full bg-gradient-to-br from-cyan-500/20 via-violet-500/20 to-fuchsia-500/10 blur-3xl"
        />
        <div className="mx-auto max-w-2xl">
          <Reveal>
            <Link href="/blog" className="inline-flex items-center gap-1.5 text-sm text-slate-400 hover:text-cyan-300">
              <ArrowRightIcon width={14} height={14} className="rotate-180" /> Back to blog
            </Link>
            <span className="mt-5 inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
              Blog
            </span>
            <h1 className="mt-5 text-3xl font-bold leading-[1.1] tracking-tight text-white sm:text-4xl">{post.title}</h1>
            <div className="mt-4 flex items-center gap-3 text-sm text-slate-500">
              {publishedLabel && <span suppressHydrationWarning>{publishedLabel}</span>}
              {publishedLabel && <span aria-hidden="true">·</span>}
              <span className="inline-flex items-center gap-1">
                <ClockIcon width={13} height={13} /> {readTime(post.content)} min read
              </span>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="px-6 pb-24">
        <Reveal className="mx-auto max-w-2xl" variant="scale">
          {post.coverImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={post.coverImageUrl}
              alt=""
              className="mb-8 aspect-[16/9] w-full rounded-2xl object-cover shadow-lg shadow-black/30"
            />
          )}
          <div
            className="text-base leading-relaxed text-slate-300 [&_a]:text-cyan-400 [&_a]:underline [&_h1]:mt-6 [&_h1]:text-3xl [&_h1]:font-bold [&_h1]:text-white [&_h2]:mt-6 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-white [&_h3]:mt-4 [&_h3]:font-semibold [&_h3]:text-white [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_p]:mt-3 [&_blockquote]:mt-3 [&_blockquote]:border-l-2 [&_blockquote]:border-cyan-500/40 [&_blockquote]:pl-4 [&_blockquote]:text-slate-400 [&_pre]:mt-3 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:bg-black/40 [&_pre]:p-4 [&_code]:font-mono [&_code]:text-sm [&_hr]:mt-6 [&_hr]:border-white/10 first:[&_*]:mt-0"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </Reveal>

        <Reveal className="mx-auto mt-16 max-w-2xl border-t border-white/10 pt-8 text-center">
          <p className="text-sm text-slate-500">Ready to try it yourself?</p>
          <Link
            href="/signup"
            className="mt-3 inline-block rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-6 py-3 font-medium text-white shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/30"
          >
            Start Free
          </Link>
        </Reveal>
      </section>
    </>
  );
}
