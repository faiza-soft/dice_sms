import { NextRequest, NextResponse } from 'next/server';
import { proxyToBackend, readJsonBody } from '@/lib/serverApi';

export async function GET() {
  return proxyToBackend('/webhooks/me');
}

export async function PUT(request: NextRequest) {
  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }
  return proxyToBackend('/webhooks/me', { method: 'PUT', body: JSON.stringify(body) });
}

export async function PATCH(request: NextRequest) {
  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }
  return proxyToBackend('/webhooks/me', { method: 'PATCH', body: JSON.stringify(body) });
}

export async function DELETE() {
  return proxyToBackend('/webhooks/me', { method: 'DELETE' });
}
