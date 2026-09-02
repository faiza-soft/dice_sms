import { PricingPageGrid } from '@/components/marketing/PricingPageGrid';

interface ServiceOption {
  code: string;
  name: string;
  category: string;
  priceCents: number;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [res, { q }] = await Promise.all([
    fetch(`${CORE_API_URL}/services`, { cache: 'no-store' }),
    searchParams,
  ]);
  const services: ServiceOption[] = res.ok ? await res.json() : [];

  return (
    <div className="min-h-screen bg-white text-slate-900">
      <section className="px-6 pb-20 pt-16 text-center sm:pt-20">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Flexible Pricing for Your Needs</h1>
        <p className="mx-auto mt-3 max-w-xl text-slate-500">
          Real per-service prices — no subscriptions, no hidden fees. Pay only when a code actually arrives.
        </p>

        <div className="mx-auto mt-10 max-w-5xl">
          <PricingPageGrid services={services} initialQuery={q ?? ''} />
        </div>
      </section>
    </div>
  );
}
