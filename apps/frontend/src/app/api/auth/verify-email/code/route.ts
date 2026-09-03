import { NextRequest } from 'next/server';
import { proxyToBackend, readJsonBody } from '@/lib/serverApi';

export async function POST(request: NextRequest) {
  const body = await readJsonBody(request);
  return proxyToBackend('/auth/verify-email/code', {
    method: 'POST',
    body: JSON.stringify(body ?? {}),
  });
}
