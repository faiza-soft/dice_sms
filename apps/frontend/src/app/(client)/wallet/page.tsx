import { backendFetch } from '@/lib/serverApi';
import { WalletClient } from '@/components/WalletClient';
import type { WalletData } from '@/lib/dashboardFormat';

export default async function WalletPage() {
  const walletRes = await backendFetch('/wallet');
  const wallet: WalletData | null = walletRes.ok ? await walletRes.json() : null;

  return <WalletClient initialWallet={wallet} />;
}
