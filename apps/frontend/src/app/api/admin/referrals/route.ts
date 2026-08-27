import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/serverApi';

export async function GET(request: NextRequest) {
  return proxyToBackend(`/admin/referrals${new URL(request.url).search}`);
}
