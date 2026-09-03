import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/auth';
import { setSessionCookie } from '@/lib/session';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

/**
 * Swaps the current session cookie for a freshly-signed one. Needed right
 * after email verification: the claims in the existing cookie still say
 * unverified, so without this proxy.ts would keep bouncing the user back to
 * the verification page they just completed.
 */
export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.json({ message: 'Not signed in' }, { status: 401 });
  }

  let backendRes: Response;
  try {
    backendRes = await fetch(`${CORE_API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json({ message: 'Could not reach the server. Please try again.' }, { status: 502 });
  }

  let data: { user?: unknown; accessToken?: string; message?: string };
  try {
    data = await backendRes.json();
  } catch {
    return NextResponse.json({ message: 'Unexpected response from the server.' }, { status: 502 });
  }

  if (!backendRes.ok || !data.accessToken) {
    return NextResponse.json(data, { status: backendRes.ok ? 502 : backendRes.status });
  }

  const response = NextResponse.json({ user: data.user });
  setSessionCookie(response, data.accessToken);
  return response;
}
