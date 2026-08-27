import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from './auth';

/**
 * Server-side (host network) address for the NestJS backend — this is what
 * Route Handlers and Server Components use. It is deliberately separate
 * from NEXT_PUBLIC_API_URL, which the browser uses directly for public,
 * unauthenticated data (e.g. GET /services on the pricing page) and points
 * at localhost instead of the Docker service name.
 */
const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

/**
 * Calls the NestJS backend from a Route Handler/Server Component, attaching
 * the caller's session as a Bearer token. This is the only place that reads
 * the httpOnly session cookie server-side — client components never see the
 * raw token, they only ever call this app's own /api/* routes.
 */
export async function backendFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return fetch(`${CORE_API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
    cache: 'no-store',
  });
}

/**
 * Wraps backendFetch + response parsing in the try/catch every Route Handler
 * needs but previously skipped — a malformed body, the backend being down,
 * or a non-JSON error response all used to throw uncaught and hit Next.js's
 * generic crash page instead of a controlled JSON error.
 */
export async function proxyToBackend(path: string, init: RequestInit = {}): Promise<NextResponse> {
  let res: Response;
  try {
    res = await backendFetch(path, init);
  } catch {
    return NextResponse.json({ message: 'Could not reach the server. Please try again.' }, { status: 502 });
  }

  let data: unknown;
  try {
    data = await res.json();
  } catch {
    return NextResponse.json({ message: 'Unexpected response from the server.' }, { status: 502 });
  }

  return NextResponse.json(data, { status: res.status });
}

/** Parses a Route Handler's JSON body, returning null on malformed input instead of throwing. */
export async function readJsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
