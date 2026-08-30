import { backendFetch } from '@/lib/serverApi';
import { StatsClient } from '@/components/StatsClient';
import type { Rental } from '@/lib/dashboardFormat';

export default async function StatsPage() {
  const [rentalsRes, totalRes] = await Promise.all([
    backendFetch('/rentals'),
    // /rentals only ever returns the latest 50 (a live-polling contract, not
    // a real lifetime count) — /rentals/history's `total` is a real
    // Prisma count, so a cheap limit=1 call is the honest source for the
    // "Total Rentals" stat card rather than capping it at 50 like the rest
    // of this page's charts/breakdowns do.
    backendFetch('/rentals/history?page=1&limit=1'),
  ]);
  const rentals: Rental[] = rentalsRes.ok ? await rentalsRes.json() : [];
  const lifetimeTotal: number = totalRes.ok ? (await totalRes.json()).total : rentals.length;

  return <StatsClient initialRentals={rentals} lifetimeTotal={lifetimeTotal} />;
}
