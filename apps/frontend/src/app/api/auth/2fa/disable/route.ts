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
    backendRes = await backendFetch('/auth/2fa/disable', {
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

  // See enable/route.ts — disableTwoFactor bumps tokenVersion the same way,
  // so this tab needs the freshly-issued token too or it would get logged
  // out by its own request.
  const response = NextResponse.json({ enabled: data.enabled });
  if (data.accessToken) {
    setSessionCookie(response, data.accessToken);
  }
  return response;
}
