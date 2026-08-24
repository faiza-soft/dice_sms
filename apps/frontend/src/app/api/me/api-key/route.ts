import { NextResponse } from 'next/server';
import { backendFetch } from '@/lib/serverApi';

export async function POST() {
  const res = await backendFetch('/auth/api-key/regenerate', { method: 'POST' });
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
