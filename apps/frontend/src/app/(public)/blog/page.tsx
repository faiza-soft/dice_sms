import Link from 'next/link';
import { Reveal } from '@/components/Reveal';
import { ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon } from '@/components/icons';
import { visitorHeaders } from '@/lib/visitorHeaders';

interface BlogPostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImageUrl: string | null;
  publishedAt: string;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';
const POSTS_PER_PAGE = 6;

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const visitor = await visitorHeaders();
  const [res, { page: pageParam }] = await Promise.all([
    fetch(`${CORE_API_URL}/blog`, { cache: 'no-store', headers: visitor }).catch(() => null),
    searchParams,
  ]);
  const posts: BlogPostSummary[] = res?.ok ? await res.json() : [];

  const totalPages = Math.max(1, Math.ceil(posts.length / POSTS_PER_PAGE));
  const page = Math.min(totalPages, Math.max(1, Number(pageParam) || 1));
  const pagePosts = posts.slice((page - 1) * POSTS_PER_PAGE, page * POSTS_PER_PAGE);

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <section className="px-6 pb-16 pt-16 text-center sm:pt-20">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-100">SMS Verification Resources &amp; Guides</h1>
        <p className="mx-auto mt-3 max-w-xl text-slate-500 dark:text-slate-400">
          Learn how to receive OTP codes with non-VoIP numbers, stay private online, and get the most out of DiceSMS.
        </p>
      </section>

      {posts.length === 0 && (
        <section className="px-6 pb-24">
          <p className="mx-auto max-w-7xl text-center text-sm text-slate-500 dark:text-slate-400">No posts published yet.</p>
        </section>
      )}

      {pagePosts.length > 0 && (
        <section className="px-6 pb-16">
          <div className="mx-auto grid max-w-7xl gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {pagePosts.map((post, i) => (
              <Reveal key={post.id} delayMs={i * 60}>
                <Link
                  href={`/blog/${post.slug}`}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-800">
                    {post.coverImageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={post.coverImageUrl}
                        alt=""
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <div className="h-full w-full bg-gradient-to-br from-indigo-100 via-violet-50 to-transparent dark:from-indigo-500/10 dark:via-violet-500/10 dark:to-transparent" />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="text-lg font-semibold leading-snug text-slate-900 dark:text-white">{post.title}</h3>
                    <p className="mt-1.5 line-clamp-3 flex-1 text-sm text-slate-500 dark:text-slate-400">{post.excerpt}</p>
                    <span className="mt-4 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-indigo-600 dark:text-indigo-400">
                      Read More <ArrowRightIcon width={14} height={14} />
                    </span>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {totalPages > 1 && (
        <section className="px-6 pb-24">
          <div className="mx-auto flex max-w-7xl items-center justify-center gap-2">
            <Link
              href={page > 1 ? `/blog?page=${page - 1}` : '#'}
              aria-disabled={page <= 1}
              className={`flex items-center gap-1 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium dark:border-slate-700 ${
                page <= 1 ? 'pointer-events-none text-slate-300 dark:text-slate-700' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <ChevronLeftIcon width={14} height={14} /> Prev
            </Link>
            {Array.from({ length: totalPages }).map((_, i) => {
              const n = i + 1;
              return (
                <Link
                  key={n}
                  href={`/blog?page=${n}`}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg text-sm font-medium ${
                    n === page ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
                  }`}
                >
                  {n}
                </Link>
              );
            })}
            <Link
              href={page < totalPages ? `/blog?page=${page + 1}` : '#'}
              aria-disabled={page >= totalPages}
              className={`flex items-center gap-1 rounded-lg border border-slate-200 px-3.5 py-2 text-sm font-medium dark:border-slate-700 ${
                page >= totalPages ? 'pointer-events-none text-slate-300 dark:text-slate-700' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              Next <ChevronRightIcon width={14} height={14} />
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
