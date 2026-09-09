import { proxyToBackend } from '@/lib/serverApi';

export async function GET() {
  return proxyToBackend('/admin/providers/available-names');
}
