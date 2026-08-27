import Link from 'next/link';
import DOMPurify from 'isomorphic-dompurify';
import { PageHeader } from '@/components/marketing/PageHeader';
import { MagneticButton } from '@/components/marketing/MagneticButton';
import { Reveal } from '@/components/Reveal';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export default async function AboutPage() {
  const res = await fetch(`${CORE_API_URL}/pages/about`, { cache: 'no-store' });
  const page = res.ok ? await res.json() : { content: '' };
  const html = DOMPurify.sanitize(page.content);

  return (
    <>
      <PageHeader
        eyebrow="About"
        title="A number you can rent, not a number you have to give up."
        subtitle="DiceSMS is a virtual phone number rental platform built around one rule: pay only when the code actually arrives."
      />

      <section className="border-t border-white/10 bg-white/[0.03] px-6 py-24">
        <Reveal className="mx-auto max-w-3xl">
          <div
            className="text-lg leading-relaxed text-slate-300 [&_a]:text-cyan-400 [&_a]:underline [&_h2]:mt-6 [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-white [&_h3]:mt-4 [&_h3]:font-semibold [&_h3]:text-white [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5 [&_p]:mt-3 first:[&_*]:mt-0"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </Reveal>
      </section>

      <section className="relative overflow-hidden px-6 py-28 text-center">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 -z-10 mx-auto h-72 w-full max-w-3xl -translate-y-1/2 rounded-full bg-gradient-to-br from-cyan-500/20 via-violet-500/15 to-transparent blur-3xl"
        />
        <Reveal variant="scale">
          <h2 className="text-3xl font-semibold text-white sm:text-4xl">Questions before you start?</h2>
          <p className="mx-auto mt-3 max-w-md text-slate-400">
            Read the FAQ, or reach out directly — we&apos;re a small team and read everything that comes in.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-4">
            <MagneticButton
              href="/contact"
              className="inline-block rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-6 py-3 font-medium text-white shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/30"
            >
              Contact us
            </MagneticButton>
            <Link
              href="/faq"
              className="rounded-lg border border-white/10 bg-white/5 px-6 py-3 font-medium text-slate-300 hover:bg-white/10"
            >
              Read the FAQ
            </Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}
