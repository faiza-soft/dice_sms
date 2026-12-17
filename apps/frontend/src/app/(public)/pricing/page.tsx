import { PricingPageGrid } from '@/components/marketing/PricingPageGrid';
import { SITE_IMAGES } from '@/lib/siteImages';
import { visitorHeaders } from '@/lib/visitorHeaders';

interface ServiceOption {
  code: string;
  name: string;
  category: string;
  priceCents: number;
  ltrDailyPriceCents?: number | null;
  rentMinutes: number;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const visitor = await visitorHeaders();
  const [res, { q }] = await Promise.all([
    fetch(`${CORE_API_URL}/services`, { cache: 'no-store', headers: visitor }).catch(() => null),
    searchParams,
  ]);
  const services: ServiceOption[] = res?.ok ? await res.json() : [];

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <section className="relative isolate overflow-hidden px-6 pb-20 pt-16 text-center sm:pt-20">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-cover bg-center opacity-[0.07] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,black,transparent)]"
          style={{ backgroundImage: `url(${SITE_IMAGES.aurora})` }}
        />
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-100">Flexible Pricing for Your Needs</h1>
        <p className="mx-auto mt-3 max-w-xl text-slate-500 dark:text-slate-400">
          Real per-service prices — no subscriptions, no hidden fees. Pay only when a code actually arrives.
        </p>

        <div className="mx-auto mt-10 max-w-7xl">
          <PricingPageGrid services={services} initialQuery={q ?? ''} />
        </div>
      </section>
    </div>
  );
}
