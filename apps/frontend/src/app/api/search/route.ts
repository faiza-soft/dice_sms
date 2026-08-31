import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/serverApi';

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get('q') ?? '';
  return proxyToBackend(`/search?q=${encodeURIComponent(q)}`);
}
