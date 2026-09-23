import { NextRequest, NextResponse } from 'next/server';
import { setSessionCookie } from '@/lib/session';
import { backendFetchRaw, readJsonBody } from '@/lib/serverApi';
import { getClientIp } from '@/lib/clientIp';
import { internalProxySecretHeader } from '@/lib/internalProxyAuth';

export async function POST(request: NextRequest) {
  const body = await readJsonBody(request);
  if (body === null) {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }

  // This endpoint creates accounts as well as logging into them, so it
  // needs the same real client IP the signup route forwards — without it
  // the self-referral check has nothing to compare against.
  const clientIp = getClientIp(request);

  let backendRes: Response;
  try {
    backendRes = await backendFetchRaw('/auth/google', {
      method: 'POST',
      headers: clientIp
        ? { 'X-Client-IP': clientIp, ...internalProxySecretHeader() }
        : {},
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
