import { resolveSiteUrl } from './site-url';

describe('resolveSiteUrl', () => {
  const original = process.env.CORS_ORIGIN;

  afterEach(() => {
    process.env.CORS_ORIGIN = original;
  });

  it('falls back to localhost:3001 when CORS_ORIGIN is unset', () => {
    delete process.env.CORS_ORIGIN;
    expect(resolveSiteUrl()).toBe('http://localhost:3001');
  });

  it('returns CORS_ORIGIN as-is when it is a single origin', () => {
    process.env.CORS_ORIGIN = 'https://odosms.com';
    expect(resolveSiteUrl()).toBe('https://odosms.com');
  });

  it('takes only the first origin from a comma-separated allowlist', () => {
    process.env.CORS_ORIGIN = 'https://odosms.com, https://admin.odosms.com';
    expect(resolveSiteUrl()).toBe('https://odosms.com');
  });
});
