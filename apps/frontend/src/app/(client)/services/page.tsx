import { ServicesClient, type FullServiceOption } from '@/components/ServicesClient';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export default async function ServicesPage() {
  const res = await fetch(`${CORE_API_URL}/services`, { cache: 'no-store' });
  const services: FullServiceOption[] = res.ok ? await res.json() : [];

  return <ServicesClient initialServices={services} />;
}
