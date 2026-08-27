import { PageHeader } from '@/components/marketing/PageHeader';
import { Reveal } from '@/components/Reveal';

const SECTIONS = [
  'Modification of Terms',
  'Prohibited Activities',
  'Accounts',
  'Phone Numbers',
  'Purchases, Cancellation & Refunds',
  'Additional Purchases & Payments',
  '3DS Agreement',
  'Wallet Transfers',
  'Referral Program',
  'Delivery',
  'Warranties Disclaimer',
  'Severability Clause',
  'Contact Us',
];

export default function TermsPage() {
  return (
    <>
      <PageHeader eyebrow="Legal" title="Terms and Conditions" />
      <section className="px-6 pb-24">
        <div className="mx-auto max-w-2xl">
          <Reveal>
            <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 p-4 text-sm text-amber-300">
              Final legal copy is pending review. The sections below outline what this document will cover.
            </div>
          </Reveal>
          <Reveal delayMs={100}>
            <ol className="mt-6 divide-y divide-white/10 rounded-2xl border border-white/10 bg-white/5 shadow-lg shadow-black/20 backdrop-blur-sm">
              {SECTIONS.map((s, i) => (
                <li key={s} className="flex items-center gap-3 px-5 py-3.5 text-sm text-slate-300">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-medium text-slate-400">
                    {i + 1}
                  </span>
                  {s}
                </li>
              ))}
            </ol>
          </Reveal>
        </div>
      </section>
    </>
  );
}
