import { NextRequest, NextResponse } from 'next/server';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

/**
 * Live check for the signup form's referral-code field. Unauthenticated by
 * necessity — it runs before the account it belongs to exists — so it goes
 * straight to the backend rather than through proxyToBackend's session
 * forwarding.
 */
export async function GET(request: NextRequest) {
  const code = new URL(request.url).searchParams.get('code') ?? '';
  if (!code) {
    return NextResponse.json({ valid: false });
  }

  try {
    const backendRes = await fetch(
      `${CORE_API_URL}/auth/referral-code/validate?code=${encodeURIComponent(code)}`,
      { cache: 'no-store' },
    );
    if (!backendRes.ok) {
      return NextResponse.json({ valid: false }, { status: backendRes.status });
    }
    return NextResponse.json(await backendRes.json());
  } catch {
    return NextResponse.json({ message: 'Could not reach the server.' }, { status: 502 });
  }
}
