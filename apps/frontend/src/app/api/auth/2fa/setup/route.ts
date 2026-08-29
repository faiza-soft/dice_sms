import { proxyToBackend } from '@/lib/serverApi';

export async function POST() {
  return proxyToBackend('/auth/2fa/setup', { method: 'POST' });
}
