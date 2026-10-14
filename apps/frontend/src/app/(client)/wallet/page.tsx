import { Suspense } from 'react';
import { backendFetch } from '@/lib/serverApi';
import { WalletClient } from '@/components/WalletClient';
import type { WalletData } from '@/lib/dashboardFormat';

const EMPTY_HISTORY = { items: [], total: 0, page: 1, limit: 20, pageCount: 1 };

export default async function WalletPage() {
  const [walletRes, historyRes] = await Promise.all([
    backendFetch('/wallet'),
    backendFetch('/wallet/transactions?page=1&limit=20'),
  ]);
  const wallet: WalletData | null = walletRes.ok ? await walletRes.json() : null;
  const initialHistory = historyRes.ok ? await historyRes.json() : EMPTY_HISTORY;

  return (
    <div className="h-full">
      {/* WalletClient reads useSearchParams() (to detect a `?checkout=return`
          landing from the deposit popup) — Next.js requires that be inside a
          Suspense boundary, same as (auth)/login/page.tsx's own. */}
      <Suspense fallback={null}>
        <WalletClient initialWallet={wallet} initialHistory={initialHistory} />
      </Suspense>
    </div>
  );
}
