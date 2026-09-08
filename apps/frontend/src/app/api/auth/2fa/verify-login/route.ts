import { NextRequest, NextResponse } from 'next/server';
import { setSessionCookie } from '@/lib/session';
import { backendFetchRaw, readJsonBody } from '@/lib/serverApi';

/**
 * Step two of the /login → /login/verify flow — takes the pendingToken from
 * login's TWO_FACTOR_REQUIRED response instead of a session cookie, since
 * there isn't one yet at this point.
 */
export async function POST(request: NextRequest) {
  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }

  let backendRes: Response;
  try {
    backendRes = await backendFetchRaw('/auth/2fa/verify-login', {
      method: 'POST',
      body: JSON.stringify(body),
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

  if (!backendRes.ok) {
    return NextResponse.json(data, { status: backendRes.status });
  }

  const response = NextResponse.json({ user: data.user });
  setSessionCookie(response, data.accessToken!);
  return response;
}
