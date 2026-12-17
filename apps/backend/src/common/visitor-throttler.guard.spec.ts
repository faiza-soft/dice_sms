import { JwtService } from '@nestjs/jwt';
import { VisitorThrottlerGuard } from './visitor-throttler.guard';

const PROXY_SECRET = 'proxy-secret';
const JWT_SECRET = 'jwt-secret';

function tracker(
  headers: Record<string, string>,
  { method = 'GET', path = '/rentals' } = {},
): Promise<string> {
  const guard = Object.create(
    VisitorThrottlerGuard.prototype,
  ) as VisitorThrottlerGuard;
  Object.assign(guard, {
    jwt: new JwtService(),
    config: {
      get: (key: string) =>
        ({ INTERNAL_PROXY_SECRET: PROXY_SECRET, JWT_SECRET })[key],
    },
  });
  const req = {
    method,
    path,
    ip: '10.0.0.1', // the Next.js server's own address
    get: (name: string) => headers[name],
  };
  return (
    guard as unknown as { getTracker(r: unknown): Promise<string> }
  ).getTracker(req);
}

const bearer = (sub: string, secret = JWT_SECRET) => ({
  authorization: `Bearer ${new JwtService().sign({ sub }, { secret })}`,
});
const viaProxy = (ip: string, secret = PROXY_SECRET) => ({
  'x-client-ip': ip,
  'x-internal-proxy-secret': secret,
});

describe('VisitorThrottlerGuard', () => {
  it('counts signed-in customers separately, whatever address they share', async () => {
    const ip = viaProxy('1.1.1.1');
    expect(await tracker({ ...bearer('a'), ...ip })).toBe('user:a');
    expect(await tracker({ ...bearer('b'), ...ip })).toBe('user:b');
  });

  it('counts guests by the address the proxy vouches for', async () => {
    expect(await tracker(viaProxy('1.1.1.1'))).toBe('1.1.1.1');
    expect(await tracker(viaProxy('2.2.2.2'))).toBe('2.2.2.2');
  });

  it('ignores an invented address or token', async () => {
    expect(await tracker(viaProxy('9.9.9.9', 'wrong'))).toBe('10.0.0.1');
    expect(await tracker({ 'x-client-ip': '9.9.9.9' })).toBe('10.0.0.1');
    expect(await tracker(bearer('a', 'forged'))).toBe('10.0.0.1');
  });

  it('keeps login attempts per address even with a valid token attached', async () => {
    expect(
      await tracker(
        { ...bearer('a'), ...viaProxy('1.1.1.1') },
        { method: 'POST', path: '/auth/login' },
      ),
    ).toBe('1.1.1.1');
  });
});
