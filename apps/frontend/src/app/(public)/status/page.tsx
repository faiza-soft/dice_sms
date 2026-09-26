import { PageHeader } from '@/components/marketing/PageHeader';
import { Reveal } from '@/components/Reveal';
import { SITE_IMAGES } from '@/lib/siteImages';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

async function checkCoreApi(): Promise<boolean> {
  try {
    const res = await fetch(`${CORE_API_URL}/health`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    return res.ok;
  } catch {
    return false;
  }
}

export default async function StatusPage() {
  const coreApiUp = await checkCoreApi();
  const checkedAt = new Date().toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

  const components = [
    { name: 'Core API & Dashboard', up: coreApiUp, detail: coreApiUp ? 'Responding normally' : 'Not responding — retry shortly' },
    { name: 'Web app', up: true, detail: 'You\'re looking at it — it rendered this page' },
  ];
  const allUp = components.every((c) => c.up);

  return (
    <>
      <PageHeader
        eyebrow="Status"
        title="System status"
        subtitle="A live check against the core API — not a historical uptime record, which we'll publish once there's enough data to be meaningful."
        image={SITE_IMAGES.servers}
      />
      <section className="min-h-screen bg-white px-6 pb-24 dark:bg-slate-950">
        <div className="mx-auto max-w-7xl">
          <Reveal>
            <div
              className={`flex items-center gap-3 rounded-2xl border p-4 shadow-lg shadow-black/5 dark:shadow-black/20 dark:backdrop-blur-sm ${
                allUp
                  ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-400/20 dark:bg-emerald-500/10'
                  : 'border-amber-200 bg-amber-50 dark:border-amber-400/20 dark:bg-amber-500/10'
              }`}
            >
              <span className={`h-2.5 w-2.5 rounded-full ${allUp ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              <p className={`text-sm font-medium ${allUp ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>
                {allUp ? 'All systems operational' : 'Degraded — one or more systems not responding'}
              </p>
            </div>
          </Reveal>

          <div className="mt-4 space-y-3">
            {components.map((c, i) => (
              <Reveal key={c.name} delayMs={(i + 1) * 80}>
                <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-lg shadow-black/5 dark:border-white/10 dark:bg-white/5 dark:shadow-black/20 dark:backdrop-blur-sm">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">{c.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{c.detail}</p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      c.up ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400' : 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400'
                    }`}
                  >
                    {c.up ? 'Operational' : 'Down'}
                  </span>
                </div>
              </Reveal>
            ))}
          </div>

          <Reveal delayMs={300}>
            <p className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">Checked at {checkedAt}, on every page load.</p>
          </Reveal>
        </div>
      </section>
    </>
  );
}
