import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from '@/lib/auth';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

/**
 * Multipart upload — same reasoning as api/me/avatar/route.ts: createProxyRoute
 * always sets Content-Type: application/json, which would corrupt the
 * multipart boundary, so this re-reads the incoming FormData and hands it to
 * a fresh fetch() instead. Backs both the cover-image picker and the content
 * editor's inline image button in AdminBlogClient/RichTextEditor.
 */
export async function POST(request: NextRequest) {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const formData = await request.formData();

  let res: Response;
  try {
    res = await fetch(`${CORE_API_URL}/admin/blog/upload-image`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
  } catch {
    return NextResponse.json({ message: 'Could not reach the server. Please try again.' }, { status: 502 });
  }

  const data = await res.json().catch(() => ({}));
  return NextResponse.json(data, { status: res.status });
}
