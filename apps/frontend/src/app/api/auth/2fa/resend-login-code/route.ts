import { NextRequest, NextResponse } from 'next/server';
import { readJsonBody } from '@/lib/serverApi';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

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

  try {
    const backendRes = await fetch(`${CORE_API_URL}/auth/2fa/resend-login-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    const data = await backendRes.json().catch(() => ({}));
    return NextResponse.json(data, { status: backendRes.status });
  } catch {
    return NextResponse.json({ message: 'Could not reach the server. Please try again.' }, { status: 502 });
  }
}
