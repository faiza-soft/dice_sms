import { visitorHeaders } from '@/lib/visitorHeaders';

const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';

/** Same live check as /status — not a hardcoded "all systems operational" claim. */
export async function checkCoreApi(): Promise<boolean> {
  try {
    const res = await fetch(`${CORE_API_URL}/health`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
    return res.ok;
  } catch {
    return false;
  }
}

/** Same real service count the homepage shows, reused here for the auth panel's bottom stat. */
export async function getServiceCountLabel(): Promise<string> {
  const visitor = await visitorHeaders();
  const res = await fetch(`${CORE_API_URL}/services`, { cache: 'no-store', headers: visitor }).catch(() => null);
  const services: unknown[] = res?.ok ? await res.json() : [];
  return services.length > 0 ? `${services.length}+ services` : 'Growing service catalog';
}
