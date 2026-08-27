import { NextRequest, NextResponse } from 'next/server';
import { proxyToBackend, readJsonBody } from '@/lib/serverApi';

export async function GET() {
  return proxyToBackend('/admin/faq');
}

export async function POST(request: NextRequest) {
  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }
  return proxyToBackend('/admin/faq', { method: 'POST', body: JSON.stringify(body) });
}
