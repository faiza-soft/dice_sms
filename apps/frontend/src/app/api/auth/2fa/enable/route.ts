import { NextRequest, NextResponse } from 'next/server';
import { setSessionCookie } from '@/lib/session';
import { backendFetch, readJsonBody } from '@/lib/serverApi';

export async function POST(request: NextRequest) {
  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }

  let backendRes: Response;
  try {
    backendRes = await backendFetch('/auth/2fa/enable', {
      method: 'POST',
      body: JSON.stringify(body),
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
