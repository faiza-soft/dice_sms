import { backendFetch } from '@/lib/serverApi';
import { WalletClient } from '@/components/WalletClient';
import type { WalletData } from '@/lib/dashboardFormat';

export default async function WalletPage() {
  const res = await backendFetch('/wallet');
  const wallet: WalletData | null = res.ok ? await res.json() : null;

  return <WalletClient initialWallet={wallet} />;
}
