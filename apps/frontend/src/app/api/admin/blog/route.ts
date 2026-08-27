import { NextRequest, NextResponse } from 'next/server';
import { proxyToBackend, readJsonBody } from '@/lib/serverApi';

export async function GET() {
  return proxyToBackend('/admin/blog');
}

export async function POST(request: NextRequest) {
  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }
  return proxyToBackend('/admin/blog', { method: 'POST', body: JSON.stringify(body) });
}
