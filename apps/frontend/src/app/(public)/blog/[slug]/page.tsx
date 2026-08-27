import { notFound } from 'next/navigation';
import DOMPurify from 'isomorphic-dompurify';
import { PageHeader } from '@/components/marketing/PageHeader';
import { Reveal } from '@/components/Reveal';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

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
      <PageHeader eyebrow="Blog" title={post.title} subtitle={publishedLabel ?? undefined} />
      <section className="px-6 pb-24">
        <Reveal className="mx-auto max-w-2xl">
          <div
            className="text-base leading-relaxed text-slate-300 [&_a]:text-cyan-400 [&_a]:underline [&_h2]:mt-6 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-white [&_h3]:mt-4 [&_h3]:font-semibold [&_h3]:text-white [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_p]:mt-3 first:[&_*]:mt-0"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </Reveal>
      </section>
    </>
  );
}
