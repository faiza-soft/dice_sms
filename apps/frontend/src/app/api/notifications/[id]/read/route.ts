import { proxyToBackend } from '@/lib/serverApi';

export async function PATCH(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyToBackend(`/notifications/${id}/read`, { method: 'PATCH' });
}
