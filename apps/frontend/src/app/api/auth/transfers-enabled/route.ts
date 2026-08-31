import { NextRequest, NextResponse } from 'next/server';
import { proxyToBackend, readJsonBody } from '@/lib/serverApi';

export async function PATCH(request: NextRequest) {
  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }
  return proxyToBackend('/auth/transfers-enabled', { method: 'PATCH', body: JSON.stringify(body) });
}
