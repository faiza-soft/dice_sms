import { NextRequest, NextResponse } from 'next/server';
import { proxyToBackend, readJsonBody } from '@/lib/serverApi';

/**
 * Lets /login/verify get a fresh code without going back through /login —
 * unauthenticated, like verify-login's own route, since there's no session
 * cookie yet at this point in the flow either.
 */
export async function POST(request: NextRequest) {
  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }

  return proxyToBackend('/auth/2fa/resend-login-code', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}
