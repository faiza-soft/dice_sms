import Link from 'next/link';
import { DashboardPageHeader } from '@/components/DashboardPageHeader';
import { CalendarIcon, ClockIcon } from '@/components/icons';
import { categoryColor } from '@/lib/categoryColor';
import { visitorHeaders } from '@/lib/visitorHeaders';

interface BlogPostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImageUrl: string | null;
  category: string;
  /** Null when the post's author has no fullName set (or their account was deleted) — no fallback is shown for it. */
  authorName: string | null;
  authorRole: string;
  publishedAt: string;
  readMinutes: number;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

/** Same published-posts data as the public /blog page, shown in the logged-in dashboard chrome instead of bouncing out to the marketing site. */
export default async function NewsPage() {
  const visitor = await visitorHeaders();
  const res = await fetch(`${CORE_API_URL}/blog`, { cache: 'no-store', headers: visitor }).catch(() => null);
  const posts: BlogPostSummary[] = res?.ok ? await res.json() : [];

  return (
    <div>
      <DashboardPageHeader
        title="News & Updates"
        subtitle="Platform announcements, carrier route expansions, and developer release notes."
      />

      {posts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm text-slate-400 dark:text-slate-500">No posts published yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {posts.map((post) => {
            const color = categoryColor(post.category);
            return (
              <Link
                key={post.id}
                href={`/news/${post.slug}`}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-indigo-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500/40"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${color.bg} ${color.text}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${color.dot}`} />
                    {post.category}
                  </span>
                  {post.coverImageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={post.coverImageUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                  )}
                  <span className="ml-auto flex shrink-0 items-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
                    <CalendarIcon width={13} height={13} />
                    {new Date(post.publishedAt).toLocaleDateString(undefined, { month: 'short', day: '2-digit', year: 'numeric' })}
                  </span>
                </div>
                <h2 className="mt-3 text-lg font-semibold text-slate-900 dark:text-slate-100">{post.title}</h2>
                <p className="mt-1.5 flex-1 text-sm text-slate-500 dark:text-slate-400">{post.excerpt}</p>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
                  {post.authorName ? (
                    <span className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {post.authorName.charAt(0)}
                      </span>
                      <span className="flex flex-col leading-tight">
                        <span className="font-medium text-slate-600 dark:text-slate-300">{post.authorName}</span>
                        <span className="text-slate-400 dark:text-slate-500">{post.authorRole}</span>
                      </span>
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className="flex items-center gap-1.5 text-slate-400 dark:text-slate-500">
                    <ClockIcon width={13} height={13} />
                    {post.readMinutes} min read
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
