import { NextResponse } from 'next/server';
import { backendFetch } from '@/lib/serverApi';
import { clearSessionCookie } from '@/lib/session';

export async function POST() {
  // Best-effort — bumps tokenVersion so this token (and any other) stops
  // validating immediately (see auth.service.ts). The cookie still gets
  // cleared below even if this fails, so the user is never stuck logged in
  // on this device just because the backend was briefly unreachable.
  await backendFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);

  const response = NextResponse.json({ success: true });
  clearSessionCookie(response);
  return response;
}
