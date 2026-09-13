import { NextRequest, NextResponse } from 'next/server';
import { proxyToBackend, readJsonBody } from './serverApi';

type Params = Record<string, string>;
type PathResolver = (request: NextRequest, params: Params) => string;

interface MethodSpec {
  /** Backend path to forward to — a literal, or a function for query-string
   *  forwarding / dynamic [id]-style segments. */
  path: string | PathResolver;
  /** Read+forward a JSON body. Default: true for POST/PUT/PATCH, false for GET/DELETE. */
  body?: boolean;
}

type MethodName = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type RouteContext = { params: Promise<Params> };

/**
 * Builds Route Handler exports for the pure-proxy shape most of this app's
 * API routes reduce to (see docs/CODE_REVIEW.md H-3) — read a JSON body if
 * expected, forward to the backend, return its response as-is. A catch-all
 * route was considered and rejected: several routes remap their frontend
 * path to a different backend path (e.g. /api/me -> /auth/me, /api/webhooks
 * -> /webhooks/me), one (admin/settings) uses a different backend path per
 * HTTP method on the same file, and query-string forwarding is
 * inconsistent by design across routes — a catch-all would need the same
 * per-route mapping data anyway, just harder to diff. This factory keeps
 * that data explicit per file while removing the duplicated logic around
 * it.
 *
 * Session-cookie routes (login/signup/refresh/2fa/logout), multipart
 * uploads, CSV export, and other routes with real logic beyond forwarding
 * stay hand-written and don't use this.
 */
export function createProxyRoute(
  methods: Partial<Record<MethodName, string | PathResolver | MethodSpec>>,
) {
  const handlers = {} as Record<
    MethodName,
    (request: NextRequest, context?: RouteContext) => Promise<NextResponse>
  >;

  (Object.keys(methods) as MethodName[]).forEach((method) => {
    const spec = methods[method]!;
    const normalized: MethodSpec =
      typeof spec === 'string' || typeof spec === 'function' ? { path: spec } : spec;
    const wantsBody =
      normalized.body ?? (method === 'POST' || method === 'PUT' || method === 'PATCH');

    handlers[method] = async (request: NextRequest, context?: RouteContext) => {
      const params = context ? await context.params : {};
      const path =
        typeof normalized.path === 'function' ? normalized.path(request, params) : normalized.path;

      if (!wantsBody) {
        return proxyToBackend(path, method === 'GET' ? undefined : { method });
      }
      const body = await readJsonBody(request);
      if (body === null) {
        return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
      }
      return proxyToBackend(path, { method, body: JSON.stringify(body) });
    };
  });

  return handlers;
}
