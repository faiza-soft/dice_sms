import { NextResponse } from 'next/server';
import { backendFetch } from '@/lib/serverApi';

export async function GET() {
  const res = await backendFetch('/admin/providers');
  const data = await res.json();
  return NextResponse.json(data, { status: res.status });
}
