import { headers } from 'next/headers';
import { getClientIp } from './clientIp';
import { internalProxySecretHeader } from './internalProxyAuth';

/**
 * Tells the backend which visitor a server-side request is made for. Without
 * it every visitor looks like this one server, and they all share a single
 * rate limit (see the backend's VisitorThrottlerGuard). Must be sent on every
 * server-side call to the backend.
 */
export async function visitorHeaders(): Promise<Record<string, string>> {
  const clientIp = getClientIp({ headers: await headers() });
  return clientIp ? { 'X-Client-IP': clientIp, ...internalProxySecretHeader() } : {};
}
