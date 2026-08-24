interface ServiceOption {
  code: string;
  name: string;
  priceCents: number;
}

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

function formatPrice(cents: number) {
  return `$${(cents / 100).toFixed(2)}`;
}

export default async function PricingPage() {
  const res = await fetch(`${CORE_API_URL}/services`, { cache: 'no-store' });
  const services: ServiceOption[] = res.ok ? await res.json() : [];

  return (
    <section className="px-6 py-16 max-w-2xl mx-auto">
      <h1 className="text-2xl font-semibold">Simple, pay-per-use pricing</h1>
      <p className="mt-2 text-white/70 text-sm">
        Pay only when you actually receive the SMS code — nothing is charged for a failed rental.
      </p>
      <table className="w-full text-sm mt-6">
        <thead className="text-left text-white/50">
          <tr>
            <th className="pb-2">Service</th>
            <th className="pb-2">Price</th>
          </tr>
        </thead>
        <tbody>
          {services.map((s) => (
            <tr key={s.code} className="border-t border-white/10">
              <td className="py-2">{s.name}</td>
              <td className="py-2">{formatPrice(s.priceCents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
