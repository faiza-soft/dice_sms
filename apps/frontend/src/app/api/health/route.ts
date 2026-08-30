import { NextResponse } from 'next/server';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

/** Unauthenticated passthrough to the backend's public /health — backs the Sidebar's live "Carrier Network" status dot. */
export async function GET() {
  try {
    const res = await fetch(`${CORE_API_URL}/health`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    return NextResponse.json({ ok: res.ok });
  } catch {
    return NextResponse.json({ ok: false });
  }
}
