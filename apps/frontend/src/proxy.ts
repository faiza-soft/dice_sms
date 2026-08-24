import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth';

/**
 * Single frontend, three access tiers, guarded here instead of via separate
 * deployable apps:
 *  - /                (public)  no auth required
 *  - /dashboard, /wallet, /history, ...  (client)  any logged-in user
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

  const isAdminRoute = pathname.startsWith('/admin');
  const isClientRoute = ['/dashboard', '/wallet', '/history', '/referrals', '/profile'].some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (!isAdminRoute && !isClientRoute) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (!session) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('redirect', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAdminRoute && session.role !== 'admin') {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/wallet/:path*', '/history/:path*', '/referrals/:path*', '/profile/:path*', '/admin/:path*'],
};
