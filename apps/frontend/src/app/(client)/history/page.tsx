import { backendFetch } from '@/lib/serverApi';
import { HistoryClient } from '@/components/HistoryClient';
import type { Rental } from '@/lib/dashboardFormat';

const EMPTY_HISTORY = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function HistoryPage() {
  const [rentalsRes, historyRes] = await Promise.all([
    backendFetch('/rentals'),
    backendFetch('/rentals/history?page=1&limit=10'),
  ]);
  const rentals: Rental[] = rentalsRes.ok ? await rentalsRes.json() : [];
  const initialHistory = historyRes.ok ? await historyRes.json() : EMPTY_HISTORY;

  return (
    <div className="h-full">
      <HistoryClient initialRentals={rentals} initialHistory={initialHistory} />
    </div>
  );
}
