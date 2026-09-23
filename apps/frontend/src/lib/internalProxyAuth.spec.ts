/**
 * ADR-007 — shared secret sent alongside X-Client-IP so the backend can
 * tell a genuine proxy-route request apart from a caller hitting it
 * directly and spoofing that header (see the backend's
 * auth/internal-proxy-secret.ts + auth.controller.ts).
 */
describe('internalProxySecretHeader', () => {
  const originalEnv = process.env.INTERNAL_PROXY_SECRET;
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.INTERNAL_PROXY_SECRET = originalEnv;
    (process.env as { NODE_ENV?: string }).NODE_ENV = originalNodeEnv;
    jest.resetModules();
  });

  it('sends the configured secret when set', async () => {
    process.env.INTERNAL_PROXY_SECRET = 'a-real-shared-secret';
    jest.resetModules();
    const { internalProxySecretHeader } = await import('./internalProxyAuth');

    expect(internalProxySecretHeader()).toEqual({
      'X-Internal-Proxy-Secret': 'a-real-shared-secret',
    });
  });

  it('falls back to the dev default outside production', async () => {
    delete process.env.INTERNAL_PROXY_SECRET;
    (process.env as { NODE_ENV?: string }).NODE_ENV = 'test';
    jest.resetModules();
    const { internalProxySecretHeader } = await import('./internalProxyAuth');

    expect(internalProxySecretHeader()).toEqual({
      'X-Internal-Proxy-Secret': 'dev-internal-secret-change-me',
    });
  });

  it('throws instead of silently using the dev default in production', async () => {
    delete process.env.INTERNAL_PROXY_SECRET;
    (process.env as { NODE_ENV?: string }).NODE_ENV = 'production';
    jest.resetModules();
    const { internalProxySecretHeader } = await import('./internalProxyAuth');

    expect(() => internalProxySecretHeader()).toThrow(
      'INTERNAL_PROXY_SECRET must be set to a non-default value in production',
    );
  });
});
