import { ServicesClient, type FullServiceOption } from '@/components/ServicesClient';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export default async function ServicesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  // Lets the TopBar search dropdown deep-link straight into a filtered
  // view (`/services?q=whatsapp`) instead of landing on the unfiltered list.
  const initialQuery = typeof sp.q === 'string' ? sp.q : '';

  const res = await fetch(`${CORE_API_URL}/services`, { cache: 'no-store' });
  const services: FullServiceOption[] = res.ok ? await res.json() : [];

  return <ServicesClient initialServices={services} initialQuery={initialQuery} />;
}
