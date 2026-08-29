import { NextRequest, NextResponse } from 'next/server';
import { backendFetch } from '@/lib/serverApi';

// CSV, not JSON — proxyToBackend assumes a JSON body, so this passes the raw
// text and headers through directly instead.
export async function GET(request: NextRequest) {
  let res: Response;
  try {
    res = await backendFetch(`/admin/payments/export${new URL(request.url).search}`);
  } catch {
    return NextResponse.json({ message: 'Could not reach the server. Please try again.' }, { status: 502 });
  }
  const body = await res.text();
  return new NextResponse(body, {
    status: res.status,
    headers: {
      'Content-Type': res.headers.get('content-type') ?? 'text/csv',
      'Content-Disposition': res.headers.get('content-disposition') ?? 'attachment; filename="payments.csv"',
    },
  });
}
