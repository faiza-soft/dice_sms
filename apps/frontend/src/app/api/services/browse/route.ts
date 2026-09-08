import { NextRequest, NextResponse } from 'next/server';
import { backendFetchRaw } from '@/lib/serverApi';

/** Public, like the backend route it forwards to — the Services page's client-side tab/page/search refetches land here. */
export async function GET(request: NextRequest) {
  const qs = new URL(request.url).search;
  try {
    const backendRes = await backendFetchRaw(`/services/browse${qs}`);
    const data = await backendRes.json().catch(() => ({}));
    return NextResponse.json(data, { status: backendRes.status });
  } catch {
    return NextResponse.json({ message: 'Could not reach the server. Please try again.' }, { status: 502 });
  }
}
