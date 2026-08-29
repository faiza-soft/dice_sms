import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/serverApi';

export async function POST(_request: NextRequest, context: { params: Promise<{ rentalId: string }> }) {
  const { rentalId } = await context.params;
  return proxyToBackend(`/admin/payments/rentals/${rentalId}/refund`, { method: 'POST' });
}
