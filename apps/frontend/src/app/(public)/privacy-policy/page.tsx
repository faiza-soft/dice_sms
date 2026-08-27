import DOMPurify from 'isomorphic-dompurify';
import { PageHeader } from '@/components/marketing/PageHeader';
import { Reveal } from '@/components/Reveal';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export default async function PrivacyPolicyPage() {
  const res = await fetch(`${CORE_API_URL}/pages/privacy-policy`, { cache: 'no-store' });
  const page = res.ok ? await res.json() : { title: 'Privacy Policy', content: '' };
  const html = DOMPurify.sanitize(page.content);

  return (
    <>
      <PageHeader eyebrow="Legal" title={page.title || 'Privacy Policy'} />
      <section className="px-6 pb-24">
        <div className="mx-auto max-w-2xl">
          <Reveal>
            <div
              className="rounded-2xl border border-white/10 bg-white/5 p-6 text-sm leading-relaxed text-slate-300 shadow-lg shadow-black/20 backdrop-blur-sm [&_a]:text-cyan-400 [&_a]:underline [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-white [&_h3]:mt-3 [&_h3]:font-semibold [&_h3]:text-white [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_p]:mt-2 first:[&_*]:mt-0"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          </Reveal>
        </div>
      </section>
    </>
  );
}
