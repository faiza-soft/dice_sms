import Link from 'next/link';
import { PageHeader } from '@/components/marketing/PageHeader';
import { MagneticButton } from '@/components/marketing/MagneticButton';
import { Reveal } from '@/components/Reveal';
import { LayersIcon, LockIcon, ShieldIcon } from '@/components/icons';

const VALUES = [
  {
    icon: ShieldIcon,
    title: 'Trust by design',
    body: 'The billing model itself is the proof: you are only ever charged for a number that actually delivered a code. We don’t ask you to trust our word — the ledger enforces it.',
  },
  {
    icon: LockIcon,
    title: 'Privacy by default',
    body: 'Your real phone number is yours. DiceSMS exists so it never has to touch a form field it doesn’t need to.',
  },
  {
    icon: LayersIcon,
    title: 'Reliability first',
    body: 'One upstream provider going dark shouldn’t take the platform down with it. Rentals route through a provider-abstraction layer built to fail over, not fail.',
  },
];

export default function AboutPage() {
  return (
    <>
      <PageHeader
        eyebrow="About"
        title="A number you can rent, not a number you have to give up."
        subtitle="DiceSMS is a virtual phone number rental platform built around one rule: pay only when the code actually arrives."
      />
      <section className="px-6 pb-24">
        <Reveal className="mx-auto max-w-3xl">
          <p className="text-2xl font-medium leading-snug text-slate-300 sm:text-3xl">
            Every signup form on the internet wants a phone number. Handing over your real one — to test an
            integration, try a service once, or just avoid another source of spam — is a small decision with a
            long tail.{' '}
            <span className="text-slate-500">
              DiceSMS gives that form a number that works, receives the code, and then stops mattering.
            </span>
          </p>
        </Reveal>
      </section>

      <section className="border-t border-white/10 bg-white/[0.03] px-6 py-24">
        <div className="mx-auto max-w-5xl">
          <Reveal>
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400">Principles</span>
            <h2 className="mt-3 text-3xl font-semibold text-white sm:text-4xl">What we build around.</h2>
          </Reveal>
          <div className="mt-14 grid gap-x-8 gap-y-12 sm:grid-cols-3">
            {VALUES.map((v, i) => (
              <Reveal key={v.title} delayMs={i * 100} className={i === 1 ? 'sm:mt-10' : ''}>
                <span aria-hidden="true" className="text-sm font-semibold text-cyan-400/40">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="mt-3 flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
                  <v.icon width={20} height={20} />
                </span>
                <h3 className="mt-4 text-lg font-semibold text-white">{v.title}</h3>
                <p className="mt-1.5 text-sm text-slate-400">{v.body}</p>
              </Reveal>
            ))}
          </div>
        </div>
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
