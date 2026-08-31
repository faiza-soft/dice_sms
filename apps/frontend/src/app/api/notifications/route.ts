import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/serverApi';

export async function GET(request: NextRequest) {
  const qs = request.nextUrl.search;
  return proxyToBackend(`/notifications${qs}`);
}
