import Link from 'next/link';
import DOMPurify from 'isomorphic-dompurify';
import { PageHeader } from '@/components/marketing/PageHeader';
import { MagneticButton } from '@/components/marketing/MagneticButton';
import { Reveal } from '@/components/Reveal';
import { ShieldIcon, LockIcon, LayersIcon, type IconProps } from '@/components/icons';
import { SITE_IMAGES } from '@/lib/siteImages';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

const VALUES: { icon: (props: IconProps) => React.ReactElement; title: string; body: string }[] = [
  {
    icon: ShieldIcon,
    title: 'Trust by design',
    body: "The billing model itself is the proof: you are only ever charged for a number that actually delivered a code. We don't ask you to trust our word — the ledger enforces it.",
  },
  {
    icon: LockIcon,
    title: 'Privacy by default',
    body: "Your real phone number is yours. DiceSMS exists so it never has to touch a form field it doesn't need to.",
  },
  {
    icon: LayersIcon,
    title: 'Reliability first',
    body: "One upstream provider going dark shouldn't take the platform down with it. Rentals route through a provider-abstraction layer built to fail over, not fail.",
  },
];

interface CountResponse {
  length: number;
}

export default async function AboutPage() {
  const [pageRes, servicesRes, featuresRes] = await Promise.all([
    fetch(`${CORE_API_URL}/pages/about`, { cache: 'no-store' }),
    fetch(`${CORE_API_URL}/services`, { cache: 'no-store' }).catch(() => null),
    fetch(`${CORE_API_URL}/features`, { cache: 'no-store' }).catch(() => null),
  ]);
  const page = pageRes.ok ? await pageRes.json() : { content: '' };
  const html = DOMPurify.sanitize(page.content);
  const services: CountResponse[] = servicesRes?.ok ? await servicesRes.json() : [];
  const features: CountResponse[] = featuresRes?.ok ? await featuresRes.json() : [];

  const stats = [
    { value: services.length > 0 ? `${services.length}+` : '—', label: 'Services supported' },
    { value: features.length > 0 ? String(features.length) : '—', label: 'Platform features' },
    { value: '5%', label: 'Referral commission' },
    { value: '40 days', label: 'Commission window' },
  ];

  return (
    <>
      <PageHeader
        eyebrow="About"
        title="A number you can rent, not a number you have to give up."
        subtitle="DiceSMS is a virtual phone number rental platform built around one rule: pay only when the code actually arrives."
        image={SITE_IMAGES.aurora}
      />

      {/* ================= LEDE ================= */}
      <section className="min-h-screen border-t border-slate-100 bg-slate-50 px-6 py-24 dark:border-slate-800 dark:bg-slate-900/40">
        <Reveal className="mx-auto max-w-7xl text-center">
          <div
            className="text-2xl font-medium leading-snug text-slate-700 sm:text-3xl [&_a]:text-cyan-600 [&_a]:underline [&_p]:mt-4 first:[&_*]:mt-0 dark:text-slate-200 dark:[&_a]:text-cyan-400"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </Reveal>
      </section>

      {/* ================= WHAT WE BUILD AROUND ================= */}
      <section className="bg-white px-6 py-28 dark:bg-slate-950">
        <div className="mx-auto max-w-7xl">
          <Reveal className="text-center">
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">Principles</span>
            <h2 className="mx-auto mt-3 max-w-md text-3xl font-semibold leading-tight text-slate-900 sm:text-4xl dark:text-white">
              What we build around.
            </h2>
          </Reveal>
          <div className="mt-14 grid gap-6 md:grid-cols-3">
            {VALUES.map((v, i) => (
              <Reveal key={v.title} delayMs={i * 100} variant="scale">
                <div className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-lg hover:shadow-cyan-500/5 dark:border-white/10 dark:bg-white/5">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-400">
                    <v.icon width={20} height={20} />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">{v.title}</h3>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{v.body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ================= BY THE NUMBERS ================= */}
      <section className="border-t border-slate-100 bg-slate-50 px-6 py-20 dark:border-slate-800 dark:bg-slate-900/40">
        <Reveal className="mx-auto max-w-7xl">
          <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 sm:grid-cols-4 sm:divide-y-0 dark:divide-white/10 dark:border-white/10">
            {stats.map((s) => (
              <div key={s.label} className="flex flex-col items-center justify-center gap-1 px-4 py-8 text-center">
                <span className="bg-gradient-to-r from-cyan-400 to-violet-400 bg-clip-text text-3xl font-bold text-transparent sm:text-4xl">
                  {s.value}
                </span>
                <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">{s.label}</span>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* ================= SMALL TEAM ================= */}
      <section className="bg-white px-6 py-28 dark:bg-slate-950">
        <div className="mx-auto grid max-w-7xl items-center gap-12 md:grid-cols-2">
          <Reveal variant="scale">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={SITE_IMAGES.smallTeam}
              alt=""
              className="aspect-[4/3] w-full rounded-2xl border border-slate-200 object-cover shadow-xl shadow-black/30 dark:border-white/10"
            />
          </Reveal>
          <Reveal className="text-center md:text-left">
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">Behind it</span>
            <h2 className="mt-3 text-3xl font-semibold leading-tight text-slate-900 sm:text-4xl dark:text-white">
              A small team, not a ticket queue.
            </h2>
            <p className="mt-5 text-slate-500 dark:text-slate-400">
              DiceSMS is built and run by a small team — no chatbot standing between you and an answer, no message
              that disappears into a queue. If something&apos;s broken, unclear, or just missing, write to us and a
              real person reads it.
            </p>
            <Link
              href="/contact"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300"
            >
              Get in touch →
            </Link>
          </Reveal>
        </div>
      </section>

      {/* ================= FINAL CTA ================= */}
      <section className="relative overflow-hidden bg-white px-6 py-28 text-center dark:bg-slate-950">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 -z-10 mx-auto h-72 w-full max-w-3xl -translate-y-1/2 rounded-full bg-gradient-to-br from-cyan-500/20 via-violet-500/15 to-transparent blur-3xl"
        />
        <Reveal variant="scale" className="mx-auto max-w-7xl">
          <h2 className="text-3xl font-semibold text-slate-900 sm:text-4xl dark:text-white">Questions before you start?</h2>
          <p className="mx-auto mt-3 max-w-md text-slate-500 dark:text-slate-400">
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
              className="rounded-lg border border-slate-200 bg-white px-6 py-3 font-medium text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10"
            >
              Read the FAQ
            </Link>
          </div>
        </Reveal>
      </section>
    </>
  );
}
