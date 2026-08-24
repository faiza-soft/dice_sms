import { NextRequest, NextResponse } from 'next/server';
import { backendFetch } from '@/lib/serverApi';

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = await request.json();
  const res = await backendFetch(`/admin/providers/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
