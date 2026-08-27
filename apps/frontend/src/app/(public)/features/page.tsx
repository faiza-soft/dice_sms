import { PageHeader } from '@/components/marketing/PageHeader';
import { MagneticButton } from '@/components/marketing/MagneticButton';
import { Reveal } from '@/components/Reveal';
import {
  CodeIcon,
  HistoryIcon,
  LayersIcon,
  MessageSquareIcon,
  ShieldIcon,
  UsersIcon,
  WalletIcon,
} from '@/components/icons';

const FEATURES = [
  {
    icon: ShieldIcon,
    title: 'No code, no charge',
    body: 'Your balance is only debited the moment a verification code actually arrives. Rent a number, wait it out, and if nothing shows up your credits are untouched — every time, automatically.',
  },
  {
    icon: HistoryIcon,
    title: 'Short & long-term rentals',
    body: 'Use a quick 7-minute window for a one-time signup, or keep a number alive for days with a long-term rental (LTR) when a service needs to re-send codes on the same number.',
  },
  {
    icon: MessageSquareIcon,
    title: 'Live status, no refreshing',
    body: 'A background worker polls every active rental every 3 seconds. The moment a code lands, your dashboard updates on its own — no manual refresh, no missed windows.',
  },
  {
    icon: WalletIcon,
    title: 'Crypto-first wallet',
    body: 'Deposit with crypto, transfer balance to another account by email, and keep a full transaction ledger with every rental charge and deposit itemized.',
  },
  {
    icon: CodeIcon,
    title: 'sms-activate-compatible API',
    body: 'A drop-in public API surface mirrors the sms-activate contract — existing bots, scripts, and automation tooling work against DiceSMS with zero code changes.',
  },
  {
    icon: LayersIcon,
    title: 'Multi-provider reliability',
    body: 'Rentals are routed through a provider-abstraction layer rather than a single upstream supplier, so the platform isn’t exposed to one provider’s outages or shutdowns.',
  },
  {
    icon: UsersIcon,
    title: 'Referral program',
    body: 'Every account gets a personal referral link. Share it, and signups through your link are tracked against your account from day one.',
  },
];

export default function FeaturesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Features"
        title="Everything the platform does, in detail."
        subtitle="Each capability below exists to make one thing true: renting a number should be fast, cheap, and risk-free."
      />
      <section className="px-6 pb-16">
        <div className="mx-auto max-w-4xl divide-y divide-white/10">
          {FEATURES.map((f, i) => {
            const flip = i % 2 === 1;
            return (
              <Reveal key={f.title} delayMs={i * 50}>
                <div
                  className={`flex flex-col gap-6 py-10 sm:flex-row sm:items-center ${flip ? 'sm:flex-row-reverse sm:text-right' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    className="select-none text-6xl font-bold text-white/10 sm:text-7xl"
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div className={`flex flex-1 items-start gap-4 ${flip ? 'sm:flex-row-reverse' : ''}`}>
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
                      <f.icon width={22} height={22} />
                    </span>
                    <div>
                      <h2 className="text-xl font-semibold text-white">{f.title}</h2>
                      <p className="mt-1.5 max-w-lg text-slate-400">{f.body}</p>
                    </div>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
        <Reveal delayMs={FEATURES.length * 50} className="mt-14 text-center">
          <MagneticButton
            href="/signup"
            className="inline-block rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-7 py-3.5 font-medium text-white shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/30"
          >
            Start Free
          </MagneticButton>
        </Reveal>
      </section>
    </>
  );
}
