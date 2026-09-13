import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';
import { setSessionCookie } from '@/lib/session';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const CORE_API_URL = process.env.CORE_API_URL ?? 'http://backend:3000';
// Refresh once less than a day remains on the 7-day token, rather than
// waiting for it to actually expire — an active user should never see a
// surprise logout; an inactive one still hard-expires at the real 7-day
// mark, since nothing here runs unless a matched route is actually visited.
const REFRESH_WHEN_SECONDS_LEFT = 24 * 60 * 60;

/**
 * Best-effort sliding-session refresh: exchanges the current (still-valid,
 * soon-to-expire) token for a fresh 7-day one via the backend's own
 * POST /auth/refresh (which re-checks ban status server-side rather than
 * just re-signing the same claims). Returns null on any failure — the
 * request proceeds with the existing token either way, so a backend
 * hiccup here never blocks navigation, it just skips this refresh.
 */
async function tryRefresh(token: string): Promise<string | null> {
  try {
    const res = await fetch(`${CORE_API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { accessToken?: string };
    return data.accessToken ?? null;
  } catch {
    return null;
  }
}

/**
 * CSRF defense for every /api/** route handler (which all rely on the
 * httpOnly session cookie for auth — SameSite=Lax alone was the only
 * defense before this). Verifying Origin/Referer against the app's own
 * origin is OWASP's standard alternative to a token-based CSRF scheme, and
 * doesn't require touching every fetch call across the app to attach a
 * token. No third-party webhook hits a /api/** route (the deposit gateway's
 * IPN lands directly on the NestJS backend), so this can apply uniformly.
 */
/**
 * Behind a reverse proxy (Coolify/Traefik, Nginx, ...) the app only ever
 * sees the proxy's internal plain-HTTP connection, so `request.nextUrl.origin`
 * reports the wrong protocol (http instead of https) even though the
 * browser's real Origin header is https — X-Forwarded-Proto/-Host is how the
 * proxy tells the app what the client actually connected with.
 */
function getSelfOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  if (!forwardedHost) return request.nextUrl.origin;
  const forwardedProto =
    request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ?? request.nextUrl.protocol.replace(':', '');
  return `${forwardedProto}://${forwardedHost}`;
}

function isTrustedOrigin(request: NextRequest): boolean {
  const selfOrigin = getSelfOrigin(request);
  const originHeader = request.headers.get('origin');
  if (originHeader) return originHeader === selfOrigin;

  const refererHeader = request.headers.get('referer');
  if (refererHeader) {
    try {
      return new URL(refererHeader).origin === selfOrigin;
    } catch {
      return false;
    }
  }

  // Neither header present — every real browser sends at least one on a
  // same-origin fetch/form POST, so treat this as untrusted rather than
  // silently allowing it through.
  return false;
}

/**
 * Single frontend, three access tiers, guarded here instead of via separate
 * deployable apps:
 *  - /                (public)  no auth required
 *  - /dashboard, /wallet, /rentals, ...  (client)  any logged-in user
 *  - /admin/*          (admin)   role === 'admin' only
 *
 * Route groups `(public)`, `(client)`, `(admin)` in src/app only affect file
 * organization/layouts — they do not appear in the URL and do not enforce
 * anything on their own, so the actual access control lives here.
 *
 * Named `proxy.ts` per Next.js 16 — this file convention was renamed from
 * `middleware.ts` (see next.js's own release notes / codemod
 * `middleware-to-proxy`); the exported function is renamed to match.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApiRoute = pathname.startsWith('/api/');

  if (isApiRoute && !SAFE_METHODS.has(request.method) && !isTrustedOrigin(request)) {
    return NextResponse.json({ message: 'Cross-site request blocked' }, { status: 403 });
  }

  // /api/admin/** route handlers only ever forward to the NestJS backend,
  // which already enforces @AdminOnly() on every admin controller — but
  // that shouldn't be the only line of defense. This is defense-in-depth,
  // not the API's primary authorization boundary.
  const isAdminApiRoute = pathname.startsWith('/api/admin');
  const isAdminRoute = isAdminApiRoute || pathname.startsWith('/admin');
  const isClientRoute = ['/dashboard', '/wallet', '/rentals', '/history', '/stats', '/payments', '/referrals', '/news', '/services', '/profile'].some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
  const isVerifyEmailRoute = pathname === '/verify-email';

  if (!isAdminRoute && !isClientRoute && !isVerifyEmailRoute) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  // The verification page has to stay reachable with no session at all — a
  // link clicked in a different browser to the one that signed up has none
  // — so it can't join the login-redirect branch below. The one thing it
  // does need handled: someone already verified landing here anyway (an old
  // bookmark, the emailed link clicked a second time) goes straight to
  // their dashboard instead of seeing the code form again.
  if (isVerifyEmailRoute) {
    if (session?.emailVerified === true) {
      const isAdminArea = session.role === 'admin' || session.role === 'staff';
      return NextResponse.redirect(new URL(isAdminArea ? '/admin' : '/dashboard', request.url));
    }
    return NextResponse.next();
  }

  if (!session) {
    if (isAdminApiRoute) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Sliding session: whichever response this request ends up producing
  // below (next(), or either role-mismatch redirect) still needs the
  // refreshed cookie attached — token is non-null here since session was
  // only derived from a present, valid one.
  const refreshedToken =
    session.exp - Math.floor(Date.now() / 1000) < REFRESH_WHEN_SECONDS_LEFT ? await tryRefresh(token!) : null;

  // staff is a lower-privilege, read-only sibling of admin (Role.staff) —
  // it belongs in the same admin area, just without mutate access, which
  // the backend enforces per-endpoint (see StaffOrAdmin()/AdminOnly()).
  const isAdminArea = session.role === 'admin' || session.role === 'staff';

  // An account that hasn't confirmed its email address doesn't reach the
  // client area at all — signup drops people on /verify-email and they stay
  // there until they enter the emailed code or click the emailed link. Only
  // page routes are gated, not /api/**: the verification page itself has to
  // be able to call the API, and the backend applies its own rules per
  // endpoint. Admin/staff are exempt — they're seeded or promoted rather
  // than self-registered, so there's no signup email to act on.
  //
  // `undefined` (rather than false) means the session predates this claim;
  // those are let through and pick the check up on their next refresh.
  if (isClientRoute && !isAdminArea && session.emailVerified === false) {
    const verifyUrl = new URL('/verify-email', request.url);
    const response = NextResponse.redirect(verifyUrl);
    if (refreshedToken) {
      setSessionCookie(response, refreshedToken);
    }
    return response;
  }

  let response: NextResponse;
  if (isAdminRoute && !isAdminArea) {
    response = isAdminApiRoute
      ? NextResponse.json({ message: 'Forbidden' }, { status: 403 })
      : NextResponse.redirect(new URL('/dashboard', request.url));
  } else if (isClientRoute && isAdminArea) {
    // Symmetric to the block above: admin/staff have no reason to be in
    // the client area — send them back to /admin instead of letting them
    // sit on a dashboard meant for regular users.
    response = NextResponse.redirect(new URL('/admin', request.url));
  } else {
    response = NextResponse.next();
  }

  if (refreshedToken) {
    setSessionCookie(response, refreshedToken);
  }
  return response;
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/wallet/:path*',
    '/payments/:path*',
    '/rentals/:path*',
    '/history/:path*',
    '/stats/:path*',
    '/referrals/:path*',
    '/news/:path*',
    '/services/:path*',
    '/profile/:path*',
    '/admin/:path*',
    '/verify-email',
    '/api/:path*',
  ],
};
