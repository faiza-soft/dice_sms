import { PageHeader } from '@/components/marketing/PageHeader';
import { MagneticButton } from '@/components/marketing/MagneticButton';
import { Reveal } from '@/components/Reveal';
import {
  CodeIcon,
  HistoryIcon,
  LayersIcon,
  LockIcon,
  MessageSquareIcon,
  ShieldIcon,
  TrendingUpIcon,
  UsersIcon,
  WalletIcon,
  type IconProps,
} from '@/components/icons';
import { SITE_IMAGES } from '@/lib/siteImages';

const ICON_MAP: Record<string, (props: IconProps) => React.ReactElement> = {
  ShieldIcon,
  HistoryIcon,
  MessageSquareIcon,
  WalletIcon,
  CodeIcon,
  LayersIcon,
  UsersIcon,
  TrendingUpIcon,
  LockIcon,
};

interface FeatureItem {
  id: string;
  icon: string;
  title: string;
  body: string;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export default async function FeaturesPage() {
  const res = await fetch(`${CORE_API_URL}/features`, { cache: 'no-store' }).catch(() => null);
  const features: FeatureItem[] = res?.ok ? await res.json() : [];

  return (
    <>
      <PageHeader
        eyebrow="Features"
        title="Everything the platform does, in detail."
        subtitle="Each capability below exists to make one thing true: renting a number should be fast, cheap, and risk-free."
        image={SITE_IMAGES.network}
      />
      <section className="min-h-screen bg-white px-6 pb-16 dark:bg-slate-950">
        <div className="mx-auto max-w-7xl divide-y divide-slate-200 dark:divide-white/10">
          {features.map((f, i) => {
            const flip = i % 2 === 1;
            const Icon = ICON_MAP[f.icon] ?? ShieldIcon;
            return (
              <Reveal key={f.id} delayMs={i * 50}>
                <div
                  className={`flex flex-col gap-6 py-10 sm:flex-row sm:items-center ${flip ? 'sm:flex-row-reverse sm:text-right' : ''}`}
                >
                  <span
                    aria-hidden="true"
                    className="select-none text-6xl font-bold text-slate-100 sm:text-7xl dark:text-white/10"
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div className={`flex flex-1 items-start gap-4 ${flip ? 'sm:flex-row-reverse' : ''}`}>
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 dark:bg-cyan-500/10 dark:text-cyan-400">
                      <Icon width={22} height={22} />
                    </span>
                    <div>
                      <h2 className="text-xl font-semibold text-slate-900 dark:text-white">{f.title}</h2>
                      <p className="mt-1.5 max-w-lg text-slate-500 dark:text-slate-400">{f.body}</p>
                    </div>
                  </div>
                </div>
              </Reveal>
            );
          })}
          {features.length === 0 && (
            <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">No features listed yet.</p>
          )}
        </div>
        <Reveal delayMs={features.length * 50} className="mt-14 text-center">
          <MagneticButton
            href="/signup"
            className="inline-block rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-7 py-3.5 font-medium text-white shadow-lg shadow-cyan-500/20 hover:shadow-cyan-500/30"
          >
            Get a Number Now
          </MagneticButton>
        </Reveal>
      </section>
    </>
  );
}
