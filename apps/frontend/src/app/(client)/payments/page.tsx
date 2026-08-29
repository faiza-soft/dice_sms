import { backendFetch } from '@/lib/serverApi';
import { PaymentsClient } from '@/components/PaymentsClient';
import type { TransactionCounts, WalletData } from '@/lib/dashboardFormat';

const EMPTY_HISTORY = { items: [], total: 0, page: 1, limit: 10, pageCount: 1 };
const EMPTY_COUNTS: TransactionCounts = { all: 0, deposits: 0, rentals: 0, refunds: 0, referrals: 0 };

export default async function PaymentsPage() {
  const [walletRes, historyRes] = await Promise.all([
    backendFetch('/wallet'),
    backendFetch('/wallet/transactions?page=1&limit=10'),
  ]);
  const wallet: WalletData | null = walletRes.ok ? await walletRes.json() : null;
  const initialHistory = historyRes.ok ? await historyRes.json() : EMPTY_HISTORY;

  return <PaymentsClient initialHistory={initialHistory} initialCounts={wallet?.transactionCounts ?? EMPTY_COUNTS} />;
}
