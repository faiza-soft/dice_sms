import { backendFetch } from '@/lib/serverApi';
import { WalletClient } from '@/components/WalletClient';
import type { WalletData } from '@/lib/dashboardFormat';

const EMPTY_HISTORY = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };

export default async function WalletPage() {
  const [walletRes, historyRes] = await Promise.all([
    backendFetch('/wallet'),
    backendFetch('/wallet/transactions?page=1&limit=10'),
  ]);
  const wallet: WalletData | null = walletRes.ok ? await walletRes.json() : null;
  const initialHistory = historyRes.ok ? await historyRes.json() : EMPTY_HISTORY;

  return (
    <div className="h-full">
      <WalletClient initialWallet={wallet} initialHistory={initialHistory} />
    </div>
  );
}
