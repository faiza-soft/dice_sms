import { backendFetch } from '@/lib/serverApi';
import { ProfileClient } from '@/components/ProfileClient';

interface Me {
  id: string;
  email: string;
  avatarUrl: string | null;
  fullName: string | null;
  backupPhone: string | null;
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

interface WebhookState {
  hasWebhook: boolean;
  url: string | null;
  isActive: boolean;
}

const EMPTY_WEBHOOK: WebhookState = { hasWebhook: false, url: null, isActive: false };

export default async function ProfilePage() {
  const [meRes, rentalsRes, webhookRes] = await Promise.all([
    backendFetch('/auth/me'),
    backendFetch('/rentals'),
    backendFetch('/webhooks/me'),
  ]);
  const me: Me | null = meRes.ok ? await meRes.json() : null;
  const rentals: Rental[] = rentalsRes.ok ? await rentalsRes.json() : [];
  const webhook: WebhookState = webhookRes.ok ? await webhookRes.json() : EMPTY_WEBHOOK;
  const activeCount = rentals.filter((r) => r.status === 'WAITING').length;

  if (!me) {
    return <p className="text-sm text-slate-500">Could not load your profile.</p>;
  }

  return <ProfileClient me={me} activeCount={activeCount} webhook={webhook} />;
}
