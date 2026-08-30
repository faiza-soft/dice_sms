import Link from 'next/link';
import { CalendarIcon, ClockIcon } from '@/components/icons';

interface BlogPostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImageUrl: string | null;
  publishedAt: string;
  readMinutes: number;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

/** Same published-posts data as the public /blog page, shown in the logged-in dashboard chrome instead of bouncing out to the marketing site. */
export default async function NewsPage() {
  const res = await fetch(`${CORE_API_URL}/blog`, { cache: 'no-store' });
  const posts: BlogPostSummary[] = res.ok ? await res.json() : [];

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">News & Updates</h1>
        <p className="mt-1 text-sm text-slate-500">Platform announcements, carrier route expansions, and developer release notes.</p>
      </div>

      {posts.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <p className="text-sm text-slate-400">No posts published yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {posts.map((post) => (
            <Link
              key={post.id}
              href={`/news/${post.slug}`}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-indigo-200 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-3">
                {post.coverImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={post.coverImageUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
                ) : (
                  <span className="h-2 w-2 shrink-0 rounded-full bg-indigo-500" />
                )}
                <span className="ml-auto flex shrink-0 items-center gap-1.5 text-xs text-slate-400">
                  <CalendarIcon width={13} height={13} />
                  {new Date(post.publishedAt).toLocaleDateString(undefined, { month: 'short', day: '2-digit', year: 'numeric' })}
                </span>
              </div>
              <h2 className="mt-3 text-lg font-semibold text-slate-900">{post.title}</h2>
              <p className="mt-1.5 flex-1 text-sm text-slate-500">{post.excerpt}</p>
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="flex items-center gap-1.5 text-slate-400">
                  <ClockIcon width={13} height={13} />
                  {post.readMinutes} min read
                </span>
                <span className="font-medium text-indigo-600">Read More →</span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
