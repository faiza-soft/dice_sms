import { proxyToBackend } from '@/lib/serverApi';

export async function POST() {
  return proxyToBackend('/webhooks/me/regenerate-secret', { method: 'POST' });
}
