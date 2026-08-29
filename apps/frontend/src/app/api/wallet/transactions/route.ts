import { NextRequest } from 'next/server';
import { proxyToBackend } from '@/lib/serverApi';

export async function GET(request: NextRequest) {
  return proxyToBackend(`/wallet/transactions${new URL(request.url).search}`);
}
