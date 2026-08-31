import { backendFetch } from '@/lib/serverApi';
import { ProfileClient } from '@/components/ProfileClient';

interface Me {
  id: string;
  email: string;
  avatarUrl: string | null;
  rentalLimit: number;
  referralCode: string;
  createdAt: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  hasApiKey: boolean;
  transfersEnabled: boolean;
}

interface Rental {
  status: string;
}

export default async function ProfilePage() {
  const [meRes, rentalsRes] = await Promise.all([backendFetch('/auth/me'), backendFetch('/rentals')]);
  const me: Me | null = meRes.ok ? await meRes.json() : null;
  const rentals: Rental[] = rentalsRes.ok ? await rentalsRes.json() : [];
  const activeCount = rentals.filter((r) => r.status === 'WAITING').length;

  if (!me) {
    return <p className="text-sm text-slate-500">Could not load your profile.</p>;
  }

  return <ProfileClient me={me} activeCount={activeCount} />;
}
