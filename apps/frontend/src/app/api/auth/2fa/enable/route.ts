import { NextRequest, NextResponse } from 'next/server';
import { setSessionCookie } from '@/lib/session';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { readJsonBody } from '@/lib/serverApi';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export async function POST(request: NextRequest) {
  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  let backendRes: Response;
  try {
    backendRes = await fetch(`${CORE_API_URL}/auth/2fa/enable`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json({ message: 'Could not reach the server. Please try again.' }, { status: 502 });
  }

  let data: { enabled?: boolean; accessToken?: string; message?: string };
  try {
    data = await backendRes.json();
  } catch {
    return NextResponse.json({ message: 'Unexpected response from the server.' }, { status: 502 });
  }

  if (!backendRes.ok) {
    return NextResponse.json(data, { status: backendRes.status });
  }

  // enableTwoFactor also bumps tokenVersion server-side (so any *other*
  // still-open session gets forced back through login() — and this time
  // it'll actually be asked for a code). That invalidates the token this
  // very request came in on too, so the response carries a fresh one to
  // keep this tab signed in instead of stranding it.
  const response = NextResponse.json({ enabled: data.enabled });
  if (data.accessToken) {
    setSessionCookie(response, data.accessToken);
  }
  return response;
}
