/**
 * @jest-environment node
 *
 * next/server's NextRequest/NextResponse need the Web Request/Response/
 * Headers globals, which jsdom (this project's default testEnvironment)
 * doesn't provide — Node 18+'s own globals do.
 */
import { NextRequest } from 'next/server';
import { proxy } from './proxy';
import { verifySessionToken } from '@/lib/auth';

jest.mock('@/lib/auth', () => ({
  SESSION_COOKIE_NAME: 'odosms_token',
  verifySessionToken: jest.fn(),
}));
jest.mock('@/lib/session', () => ({
  setSessionCookie: jest.fn(),
}));

const mockedVerify = verifySessionToken as jest.MockedFunction<
  typeof verifySessionToken
>;

function req(path: string, opts: { cookie?: string } = {}) {
  const headers = new Headers();
  if (opts.cookie) headers.set('cookie', `odosms_token=${opts.cookie}`);
  return new NextRequest(new URL(path, 'https://dicesms.example'), {
    headers,
  });
}

const clientSession = {
  sub: 'user-1',
  email: 'u@example.com',
  role: 'user' as const,
  exp: Math.floor(Date.now() / 1000) + 3600,
  emailVerified: true,
};

const adminSession = {
  ...clientSession,
  sub: 'admin-1',
  role: 'admin' as const,
};

/**
 * ADR-005 regression coverage: /esim was reachable with zero session
 * enforcement because it was simply never added to the old isClientRoute
 * allow-list (or config.matcher). proxy.ts now protects any page route by
 * default unless it's explicitly listed in PUBLIC_ROUTES — these tests
 * exercise /esim specifically (the route that was actually missed) plus the
 * general secure-by-default behavior, without re-testing every already-
 * covered branch (sliding refresh, verify-email, admin/client mismatch)
 * beyond what's needed to confirm they still work post-refactor.
 */
describe('proxy — secure-by-default route protection', () => {
  beforeEach(() => {
    mockedVerify.mockReset();
  });

  it('redirects an unauthenticated request to /esim to /login instead of letting it through', async () => {
    mockedVerify.mockResolvedValue(null);

    const res = await proxy(req('/esim'));

    expect(res.status).toBe(307); // NextResponse.redirect default
    const location = new URL(res.headers.get('location')!);
    expect(location.pathname).toBe('/login');
    expect(location.searchParams.get('redirect')).toBe('/esim');
  });

  it('lets an authenticated client through to /esim', async () => {
    mockedVerify.mockResolvedValue(clientSession);

    const res = await proxy(req('/esim', { cookie: 'valid' }));

    expect(res.headers.get('location')).toBeNull();
  });

  it('redirects an admin/staff session away from /esim (a client-area page) to /admin', async () => {
    mockedVerify.mockResolvedValue(adminSession);

    const res = await proxy(req('/esim', { cookie: 'valid' }));

    const location = new URL(res.headers.get('location')!);
    expect(location.pathname).toBe('/admin');
  });

  it('protects any other page route not explicitly listed as public, by default — e.g. a hypothetical new page', async () => {
    mockedVerify.mockResolvedValue(null);

    const res = await proxy(req('/some-brand-new-page-nobody-added-to-a-list'));

    const location = new URL(res.headers.get('location')!);
    expect(location.pathname).toBe('/login');
  });

  it('lets an unauthenticated visitor through to an explicitly public route (exact match)', async () => {
    const res = await proxy(req('/pricing'));

    expect(res.headers.get('location')).toBeNull();
    expect(mockedVerify).not.toHaveBeenCalled();
  });

  it('lets an unauthenticated visitor through to a public route matched by prefix (e.g. a blog post)', async () => {
    const res = await proxy(req('/blog/some-post-slug'));

    expect(res.headers.get('location')).toBeNull();
    expect(mockedVerify).not.toHaveBeenCalled();
  });

  it('lets an unauthenticated visitor through to the blog index (exact "/blog", no trailing slash)', async () => {
    const res = await proxy(req('/blog'));

    expect(res.headers.get('location')).toBeNull();
    expect(mockedVerify).not.toHaveBeenCalled();
  });

  it('still redirects an unauthenticated request to /admin to /login (unchanged admin-route behavior)', async () => {
    mockedVerify.mockResolvedValue(null);

    const res = await proxy(req('/admin'));

    const location = new URL(res.headers.get('location')!);
    expect(location.pathname).toBe('/login');
  });

  it('does not gate non-admin /api/** routes on a session at this layer (backend guards remain the real boundary — unchanged)', async () => {
    // A GET is a SAFE method, so the CSRF check doesn't apply either — this
    // isolates just the page-route-protection behavior this fix touched.
    const res = await proxy(req('/api/wallet/summary'));

    expect(res.headers.get('location')).toBeNull();
    expect(mockedVerify).not.toHaveBeenCalled();
  });
});

/**
 * Regression coverage: tryRefresh's own fetch to /auth/refresh had no
 * timeout, unlike backendFetch/backendFetchRaw. tryRefresh only runs for
 * protected *page* routes and /api/admin/** (plain /api/** routes return
 * early before reaching it — see the isProtectedPageRoute branch above),
 * but for those it does run on, a hung /auth/refresh previously stalled
 * the whole page navigation indefinitely with no way out short of the
 * browser's own timeout. Proven here by asserting the fetch call carries
 * an AbortSignal, not by actually waiting out a real timeout (slow and not
 * what regressed).
 */
describe('proxy — sliding-session refresh is bounded by a timeout', () => {
  const soonToExpireSession = {
    sub: 'user-1',
    email: 'u@example.com',
    role: 'user' as const,
    // Inside REFRESH_WHEN_SECONDS_LEFT (24h) — triggers tryRefresh().
    exp: Math.floor(Date.now() / 1000) + 3600,
    emailVerified: true,
  };

  beforeEach(() => {
    mockedVerify.mockReset();
    mockedVerify.mockResolvedValue(soonToExpireSession);
  });

  it('attaches an AbortSignal to the /auth/refresh call so a hung backend can never stall the request indefinitely', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ accessToken: 'new-token' }),
    });
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;

    await proxy(req('/dashboard', { cookie: 'old-token' }));

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/auth/refresh'),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });
});
