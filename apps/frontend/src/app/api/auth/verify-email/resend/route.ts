import { proxyToBackend } from '@/lib/serverApi';

export async function POST() {
  return proxyToBackend('/auth/verify-email/resend', { method: 'POST' });
}
