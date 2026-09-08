import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/serverApi';

export async function GET(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  return proxyToBackend(`/admin/providers/${id}/catalog`);
}
