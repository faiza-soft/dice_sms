import { PageHeader } from '@/components/marketing/PageHeader';
import { MagneticButton } from '@/components/marketing/MagneticButton';
import { Reveal } from '@/components/Reveal';
import { TrendingUpIcon, UsersIcon, HistoryIcon } from '@/components/icons';
import { SITE_IMAGES } from '@/lib/siteImages';

const SECONDARY_TERMS = [
  { icon: UsersIcon, label: 'Cap per referral', value: '$1,000', body: 'Maximum lifetime commission from a single referred user.' },
  { icon: HistoryIcon, label: 'Attribution window', value: '40 days', body: 'Time after signup during which a referral still counts.' },
];

export default function ReferralMarketingPage() {
  return (
    <>
      <PageHeader
        eyebrow="Referrals"
        title="Get paid for the accounts you bring in."
        subtitle="Every DiceSMS account has its own referral link. Share it, and you earn a cut of what the people you refer spend."
        image={SITE_IMAGES.network}
      />
      <section className="min-h-screen bg-white px-6 pb-28 dark:bg-slate-950">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <Reveal variant="scale">
              <div className="flex h-full flex-col justify-center rounded-3xl border border-slate-200 bg-gradient-to-br from-cyan-50 via-white to-violet-50 p-8 dark:border-white/10 dark:from-cyan-500/10 dark:via-white/5 dark:to-violet-500/10">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 to-violet-600 text-white">
                  <TrendingUpIcon width={24} height={24} />
                </span>
                <p className="mt-5 text-6xl font-bold tracking-tight text-slate-900 dark:text-white">5%</p>
                <p className="mt-1 text-lg font-medium text-slate-600 dark:text-slate-300">Commission</p>
                <p className="mt-1 max-w-xs text-sm text-slate-500 dark:text-slate-400">
                  On every successful SMS your referred users pay for.
                </p>
              </div>
            </Reveal>
            <div className="flex flex-col gap-6">
              {SECONDARY_TERMS.map((t, i) => (
                <Reveal key={t.label} delayMs={(i + 1) * 100}>
                  <div className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-lg shadow-black/5 dark:border-white/10 dark:bg-white/5 dark:shadow-black/20 dark:backdrop-blur-sm">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-400">
                      <t.icon width={18} height={18} />
                    </span>
                    <div>
                      <p className="text-2xl font-bold text-slate-900 dark:text-white">{t.value}</p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">{t.label}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>

          <Reveal delayMs={320} className="mt-14 text-center">
            <p className="text-slate-500 dark:text-slate-400">
              Your personal link and earnings live in the dashboard once you sign up — no separate application, no
              approval wait.
            </p>
            <MagneticButton
              href="/signup"
              className="mt-6 inline-block rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-7 py-3.5 font-medium text-white shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/30"
            >
              Sign up to get your link
            </MagneticButton>
          </Reveal>
        </div>
      </section>
    </>
  );
}
