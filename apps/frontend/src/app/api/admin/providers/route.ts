import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/serverApi';

export async function GET(request: NextRequest) {
  return proxyToBackend(`/admin/providers${new URL(request.url).search}`);
}
