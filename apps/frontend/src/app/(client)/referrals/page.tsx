import { backendFetch } from '@/lib/serverApi';
import { ReferralsClient, type ReferralsMe } from '@/components/ReferralsClient';

export default async function ReferralsPage() {
  const res = await backendFetch('/auth/me');
  const me: ReferralsMe | null = res.ok ? await res.json() : null;

  return <ReferralsClient initialMe={me} />;
}
