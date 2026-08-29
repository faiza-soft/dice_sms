import Link from 'next/link';
import { PageHeader } from '@/components/marketing/PageHeader';
import { Reveal } from '@/components/Reveal';

interface BlogPostSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  coverImageUrl: string | null;
  publishedAt: string;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export default async function BlogPage() {
  const res = await fetch(`${CORE_API_URL}/blog`, { cache: 'no-store' });
  const posts: BlogPostSummary[] = res.ok ? await res.json() : [];

  return (
    <>
      <PageHeader eyebrow="Blog" title="News, updates, and notes from the DiceSMS team." />
      <section className="px-6 pb-24">
        <div className="mx-auto max-w-3xl space-y-4">
          {posts.map((post, i) => (
            <Reveal key={post.id} delayMs={i * 60}>
              <Link
                href={`/blog/${post.slug}`}
                className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 shadow-lg shadow-black/20 backdrop-blur-sm transition-colors hover:border-cyan-400/30"
              >
                {post.coverImageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={post.coverImageUrl}
                    alt=""
                    className="h-20 w-28 shrink-0 rounded-xl object-cover"
                  />
                )}
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">
                    {new Date(post.publishedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}
                  </p>
                  <h2 className="mt-1 text-lg font-semibold text-white">{post.title}</h2>
                  <p className="mt-1.5 text-sm text-slate-400">{post.excerpt}</p>
                </div>
              </Link>
            </Reveal>
          ))}
          {posts.length === 0 && (
            <p className="text-center text-sm text-slate-500">No posts published yet.</p>
          )}
        </div>
      </section>
    </>
  );
}
