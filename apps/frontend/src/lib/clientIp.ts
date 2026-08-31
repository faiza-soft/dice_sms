import { NextRequest } from 'next/server';

/**
 * Best-effort real client IP, read the same way proxy.ts already reads
 * X-Forwarded-Proto/-Host for origin detection behind a reverse proxy
 * (Coolify/Traefik/Nginx). NextRequest has no reliable built-in `.ip` in
 * the App Router, and a direct local-dev connection with no proxy in front
 * sets neither header — callers that receive `undefined` should treat the
 * signal as simply unavailable, not as a distinct real value.
 */
export function getClientIp(request: NextRequest): string | undefined {
  const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (forwardedFor) return forwardedFor;
  return request.headers.get('x-real-ip')?.trim() || undefined;
}
