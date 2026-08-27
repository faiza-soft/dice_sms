import { proxyToBackend } from '@/lib/serverApi';

export async function POST() {
  return proxyToBackend('/auth/api-key/regenerate', { method: 'POST' });
}
