import { proxyToBackend } from '@/lib/serverApi';

export async function PATCH() {
  return proxyToBackend('/notifications/read-all', { method: 'PATCH' });
}
