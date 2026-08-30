import { proxyToBackend } from '@/lib/serverApi';

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyToBackend(`/rentals/${id}/finish`, { method: 'POST' });
}
