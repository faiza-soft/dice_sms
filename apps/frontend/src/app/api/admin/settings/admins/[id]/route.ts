import { proxyToBackend } from '@/lib/serverApi';

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyToBackend(`/admin/settings/admins/${id}`, { method: 'DELETE' });
}
