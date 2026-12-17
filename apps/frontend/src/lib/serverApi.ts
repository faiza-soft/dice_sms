import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME } from './auth';
import { visitorHeaders } from './visitorHeaders';

/**
 * Server-side (host network) address for the NestJS backend — this is what
 * Route Handlers and Server Components use. It is deliberately separate
 * from NEXT_PUBLIC_API_URL, which the browser uses directly for public,
 * unauthenticated data (e.g. GET /services on the pricing page) and points
 * at localhost instead of the Docker service name.
 */
// Exported so routes that can't use backendFetch/proxyToBackend below (the
// pre-session auth routes — login, signup, refresh, 2fa/* — which
// need the raw Response to extract accessToken and set the session cookie
// themselves) still share one URL instead of each redeclaring the same
// fallback string.
export const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

// Every call into the backend funnels through this one function — without a
// timeout here, a hung backend (a slow query, a stuck upstream provider call)
// hangs every Route Handler indefinitely instead of failing fast with the
// app's own "Could not reach the server" message. 15s comfortably covers a
// slow real request while still bounding a truly stuck one.
export const BACKEND_TIMEOUT_MS = 15_000;

/**
 * Calls the NestJS backend from a Route Handler/Server Component, attaching
 * the caller's session as a Bearer token. This is the only place that reads
 * the httpOnly session cookie server-side — client components never see the
 * raw token, they only ever call this app's own /api/* routes.
 */
export async function backendFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const timeoutSignal = AbortSignal.timeout(BACKEND_TIMEOUT_MS);
  return fetch(`${CORE_API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(await visitorHeaders()),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
    cache: 'no-store',
    signal: init.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal,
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

/**
 * Like backendFetch, but never attaches a session cookie — for the
 * pre-session auth routes (login, signup, refresh, 2fa/*) that call
 * the backend before a session exists and need the raw Response themselves
 * (to read accessToken and set the cookie), rather than proxyToBackend's
 * "just forward the JSON+status" shape.
 */
export async function backendFetchRaw(path: string, init: RequestInit = {}): Promise<Response> {
  const timeoutSignal = AbortSignal.timeout(BACKEND_TIMEOUT_MS);
  return fetch(`${CORE_API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(await visitorHeaders()), ...init.headers },
    cache: 'no-store',
    signal: init.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal,
  });
}

/** Parses a Route Handler's JSON body, returning null on malformed input instead of throwing. */
export async function readJsonBody(request: Request): Promise<unknown | null> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
