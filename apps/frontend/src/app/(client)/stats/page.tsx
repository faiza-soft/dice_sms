import { backendFetch } from '@/lib/serverApi';
import { StatsClient } from '@/components/StatsClient';
import type { Rental } from '@/lib/dashboardFormat';

export default async function StatsPage() {
  const rentalsRes = await backendFetch('/rentals');
  const rentals: Rental[] = rentalsRes.ok ? await rentalsRes.json() : [];

  return <StatsClient initialRentals={rentals} />;
}
