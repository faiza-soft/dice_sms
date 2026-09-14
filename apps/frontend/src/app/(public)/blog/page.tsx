import Link from 'next/link';
import { PageHeader } from '@/components/marketing/PageHeader';
import { Reveal } from '@/components/Reveal';
import { ClockIcon } from '@/components/icons';
import { SITE_IMAGES } from '@/lib/siteImages';

interface BlogPostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImageUrl: string | null;
  publishedAt: string;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

/** ~200 wpm against the excerpt — a stand-in for full content, which the list endpoint doesn't send. Always at least 1 minute. */
function readTime(excerpt: string): number {
  return Math.max(1, Math.round(excerpt.trim().split(/\s+/).length / 40));
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

export default async function BlogPage() {
  const res = await fetch(`${CORE_API_URL}/blog`, { cache: 'no-store' });
  const posts: BlogPostSummary[] = res.ok ? await res.json() : [];
  const [featured, ...rest] = posts;

  return (
    <>
      <PageHeader
        eyebrow="Blog"
        title="News, guides, and notes from the DiceSMS team."
        image={SITE_IMAGES.starfield}
      />

      {posts.length === 0 && (
        <section className="px-6 pb-24">
          <p className="mx-auto max-w-3xl text-center text-sm text-slate-500">No posts published yet.</p>
        </section>
      )}

      {featured && (
        <section className="px-6 pb-4">
          <Reveal className="mx-auto max-w-5xl">
            <Link
              href={`/blog/${featured.slug}`}
              className="group grid gap-0 overflow-hidden rounded-3xl border border-white/10 bg-white/5 shadow-lg shadow-black/20 backdrop-blur-sm transition-colors hover:border-cyan-400/30 md:grid-cols-2"
            >
              <div className="relative aspect-[16/10] overflow-hidden md:aspect-auto">
                {featured.coverImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={featured.coverImageUrl}
                    alt=""
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-cyan-500/20 via-violet-500/15 to-transparent" />
                )}
              </div>
              <div className="flex flex-col justify-center p-8 sm:p-10">
                <span className="inline-flex w-fit items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
                  Latest
                </span>
                <h2 className="mt-4 text-2xl font-semibold leading-tight text-white sm:text-3xl">{featured.title}</h2>
                <p className="mt-3 text-slate-400">{featured.excerpt}</p>
                <div className="mt-5 flex items-center gap-3 text-xs text-slate-500">
                  <span suppressHydrationWarning>{formatDate(featured.publishedAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <ClockIcon width={13} height={13} /> {readTime(featured.excerpt)} min read
                  </span>
                </div>
              </div>
            </Link>
          </Reveal>
        </section>
      )}

      {rest.length > 0 && (
        <section className="px-6 pb-24 pt-8">
          <div className="mx-auto grid max-w-5xl gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {rest.map((post, i) => (
              <Reveal key={post.id} delayMs={i * 60}>
                <Link
                  href={`/blog/${post.slug}`}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/5 shadow-lg shadow-black/20 backdrop-blur-sm transition-colors hover:border-cyan-400/30"
                >
                  <div className="aspect-[16/10] overflow-hidden">
                    {post.coverImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={post.coverImageUrl}
                        alt=""
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-cyan-500/20 via-violet-500/15 to-transparent" />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span suppressHydrationWarning>{formatDate(post.publishedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <ClockIcon width={12} height={12} /> {readTime(post.excerpt)} min
                      </span>
                    </div>
                    <h3 className="mt-2 text-lg font-semibold leading-snug text-white">{post.title}</h3>
                    <p className="mt-1.5 line-clamp-2 flex-1 text-sm text-slate-400">{post.excerpt}</p>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
