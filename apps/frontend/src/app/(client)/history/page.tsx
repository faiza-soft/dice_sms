import { backendFetch } from '@/lib/serverApi';
import { HistoryClient } from '@/components/HistoryClient';
import type { Rental } from '@/lib/dashboardFormat';

export default async function HistoryPage() {
  const res = await backendFetch('/rentals');
  const rentals: Rental[] = res.ok ? await res.json() : [];

  return (
    <div className="h-full">
      <HistoryClient initialRentals={rentals} />
    </div>
  );
}
