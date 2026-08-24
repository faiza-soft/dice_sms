import { NextRequest, NextResponse } from 'next/server';
import { setSessionCookie } from '@/lib/session';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

export async function POST(request: NextRequest) {
  const body = await request.json();

  const backendRes = await fetch(`${CORE_API_URL}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  const data = await backendRes.json();
  if (!backendRes.ok) {
    return NextResponse.json(data, { status: backendRes.status });
  }

  const response = NextResponse.json({ user: data.user });
  setSessionCookie(response, data.accessToken);
  return response;
}
