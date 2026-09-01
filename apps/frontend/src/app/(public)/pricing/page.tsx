import { PageHeader } from '@/components/marketing/PageHeader';
import { PricingTable } from '@/components/marketing/PricingTable';
import { Reveal } from '@/components/Reveal';
import { formatPrice } from '@/lib/format';

interface ServiceOption {
  code: string;
  name: string;
  priceCents: number;
  ltrDailyPriceCents: number | null;
  rentMinutes: number;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export default async function PricingPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [res, { q }] = await Promise.all([
    fetch(`${CORE_API_URL}/services`, { cache: 'no-store' }),
    searchParams,
  ]);
  const services: ServiceOption[] = res.ok ? await res.json() : [];
  const cheapest = services.length > 0 ? Math.min(...services.map((s) => s.priceCents)) : null;

  return (
    <>
      <PageHeader
        eyebrow="Pricing"
        title="Pay for outcomes, not attempts."
        subtitle="Nothing is charged for a failed rental — no subscriptions, no hidden fees, just the number you actually used."
      />
      <section className="px-6 pb-28">
        <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[1fr_2fr]">
          <div className="flex flex-row gap-6 lg:flex-col lg:gap-10">
            <Reveal variant="scale">
              <p className="text-5xl font-bold tracking-tight text-white">{services.length}</p>
              <p className="mt-1 text-sm text-slate-500">services priced</p>
            </Reveal>
            {cheapest !== null && (
              <Reveal delayMs={80} variant="scale">
                <p className="text-5xl font-bold tracking-tight text-cyan-400">{formatPrice(cheapest)}</p>
                <p className="mt-1 text-sm text-slate-500">lowest starting price</p>
              </Reveal>
            )}
          </div>
          <div>
            <Reveal>
              <PricingTable services={services} initialQuery={q ?? ''} />
            </Reveal>
            <Reveal delayMs={120}>
              <p className="mt-4 text-xs text-slate-500">
                {services.length} services shown · LTR = long-term rental, billed daily
              </p>
            </Reveal>
          </div>
        </div>
      </section>
    </>
  );
}
