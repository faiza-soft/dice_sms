import DOMPurify from 'isomorphic-dompurify';
import { PageHeader } from './PageHeader';
import { Reveal } from '../Reveal';
import { ArrowUpCircleIcon } from '../icons';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

interface StaticPageResponse {
  title: string;
  content: string;
  /** Absent entirely when the page has no row yet (see pages.service.ts's null fallback), not just null. */
  updatedAt?: string | null;
}

interface Heading {
  id: string;
  text: string;
}

/** Slugify an <h2> heading's text into a stable anchor id — same shape as the blog's slug generator. */
function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Pulls every <h2> out of the CMS-authored HTML to build a "On this page"
 * table of contents, and stamps a matching id onto each heading so the TOC
 * can link straight to it. Runs on the raw content before sanitizing — `id`
 * is in DOMPurify's default safe-attribute allowlist, so it survives.
 */
function withHeadingAnchors(html: string): { html: string; headings: Heading[] } {
  const headings: Heading[] = [];
  const withIds = html.replace(/<h2>(.*?)<\/h2>/g, (full, inner: string) => {
    const text = inner.replace(/<[^>]+>/g, '').trim();
    if (!text) return full;
    // Decode the handful of entities plain-text headings actually use (e.g. "Purchases, Cancellation & Refunds")
    // before slugifying — otherwise "&amp;" leaks into the id/anchor as a literal "amp".
    const decoded = text.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
    const id = slugify(decoded);
    headings.push({ id, text: decoded });
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { html: withIds, headings };
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

/** Shared shell for Terms & Privacy Policy — same CMS-driven content model, same "On this page" nav + typography treatment. */
export async function LegalPage({ slug, defaultTitle }: { slug: string; defaultTitle: string }) {
  const res = await fetch(`${CORE_API_URL}/pages/${slug}`, { cache: 'no-store' }).catch(() => null);
  const page: StaticPageResponse = res?.ok ? await res.json() : { title: defaultTitle, content: '', updatedAt: null };
  const { html: idHtml, headings } = withHeadingAnchors(page.content);
  const html = DOMPurify.sanitize(idHtml);

  return (
    <>
      <PageHeader
        eyebrow="Legal"
        title={page.title || defaultTitle}
        subtitle={page.updatedAt ? `Last updated ${formatDate(page.updatedAt)}` : undefined}
      />
      <section className="min-h-screen bg-white px-6 pb-28 dark:bg-slate-950">
        <div className="mx-auto grid max-w-5xl gap-10 pt-10 lg:grid-cols-[220px_1fr]">
          {headings.length > 0 && (
            <Reveal className="hidden lg:block">
              <nav className="sticky top-28 self-start">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-500">On this page</p>
                <ul className="mt-3 space-y-2 border-l border-slate-200 text-sm dark:border-white/10">
                  {headings.map((h) => (
                    <li key={h.id}>
                      <a
                        href={`#${h.id}`}
                        className="-ml-px block border-l border-transparent py-0.5 pl-4 text-slate-500 transition-colors hover:border-cyan-500/50 hover:text-cyan-600 dark:text-slate-400 dark:hover:border-cyan-400/50 dark:hover:text-cyan-300"
                      >
                        {h.text}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </Reveal>
          )}

          <Reveal className="min-w-0">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg shadow-black/5 sm:p-9 dark:border-white/10 dark:bg-white/5 dark:shadow-black/20 dark:backdrop-blur-sm">
              <div
                className="text-sm leading-relaxed text-slate-600 [&_a]:text-cyan-600 [&_a]:underline [&_h2]:mt-8 [&_h2]:scroll-mt-28 [&_h2]:border-t [&_h2]:border-slate-200 [&_h2]:pt-6 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-slate-900 [&_h3]:mt-4 [&_h3]:font-semibold [&_h3]:text-slate-900 [&_li]:mt-1.5 [&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_p]:mt-2 [&_strong]:text-slate-900 first:[&>*:first-child]:mt-0 first:[&>*:first-child]:border-t-0 first:[&>*:first-child]:pt-0 dark:text-slate-300 dark:[&_a]:text-cyan-400 dark:[&_h2]:border-white/10 dark:[&_h2]:text-white dark:[&_h3]:text-white dark:[&_strong]:text-slate-100"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            </div>
            {headings.length > 0 && (
              <a
                href="#"
                className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-cyan-600 dark:text-slate-500 dark:hover:text-cyan-300"
              >
                <ArrowUpCircleIcon width={15} height={15} /> Back to top
              </a>
            )}
          </Reveal>
        </div>
      </section>
    </>
  );
}
