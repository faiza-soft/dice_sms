import { NextResponse } from 'next/server';
import { backendFetch } from '@/lib/serverApi';

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const res = await backendFetch(`/rentals/${id}/cancel`, { method: 'POST' });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
