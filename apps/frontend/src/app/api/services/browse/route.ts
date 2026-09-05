import { NextRequest, NextResponse } from 'next/server';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

/** Public, like the backend route it forwards to — the Services page's client-side tab/page/search refetches land here. */
export async function GET(request: NextRequest) {
  const qs = new URL(request.url).search;
  try {
    const backendRes = await fetch(`${CORE_API_URL}/services/browse${qs}`, { cache: 'no-store' });
    const data = await backendRes.json().catch(() => ({}));
    return NextResponse.json(data, { status: backendRes.status });
  } catch {
    return NextResponse.json({ message: 'Could not reach the server. Please try again.' }, { status: 502 });
  }
}
