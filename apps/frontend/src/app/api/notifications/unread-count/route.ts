import { proxyToBackend } from '@/lib/serverApi';

export async function GET() {
  return proxyToBackend('/notifications/unread-count');
}
