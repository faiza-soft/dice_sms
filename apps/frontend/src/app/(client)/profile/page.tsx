import { backendFetch } from '@/lib/serverApi';
import { ProfileClient } from '@/components/ProfileClient';

interface Me {
  id: string;
  email: string;
  avatarUrl: string | null;
  fullName: string | null;
  backupPhone: string | null;
  createdAt: string;
  twoFactorEnabled: boolean;
  hasApiKey: boolean;
}

interface WebhookState {
  hasWebhook: boolean;
  url: string | null;
  isActive: boolean;
}

const EMPTY_WEBHOOK: WebhookState = { hasWebhook: false, url: null, isActive: false };

export default async function ProfilePage() {
  const [meRes, webhookRes] = await Promise.all([backendFetch('/auth/me'), backendFetch('/webhooks/me')]);
  const me: Me | null = meRes.ok ? await meRes.json() : null;
  const webhook: WebhookState = webhookRes.ok ? await webhookRes.json() : EMPTY_WEBHOOK;

  if (!me) {
    return <p className="text-sm text-slate-500">Could not load your profile.</p>;
  }

  return <ProfileClient me={me} webhook={webhook} />;
}
