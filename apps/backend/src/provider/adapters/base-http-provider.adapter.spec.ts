import {
  BaseHttpProviderAdapter,
  invalidateProviderCredentialsCache,
} from './base-http-provider.adapter';

/**
 * Direct coverage for the credential-resolution logic shared by
 * sms-man/tellabot/getatext (see docs/CODE_REVIEW.md H-2) — sms-man never
 * had its own spec file, so this is genuinely new coverage for that
 * single-secret path, not just a relocation of existing tests.
 */
class TestAdapter extends BaseHttpProviderAdapter {
  readonly name = 'test-provider';

  resolveOne() {
    return this.resolveProviderCredentials(
      'acc-1',
      { apiKey: { dbField: 'apiKeyEncrypted', envVar: 'TEST_API_KEY' } },
      'TestProvider',
    );
  }

  resolveTwo() {
    return this.resolveProviderCredentials(
      'acc-1',
      {
        user: { dbField: 'apiUsernameEncrypted', envVar: 'TEST_USER' },
        api_key: { dbField: 'apiKeyEncrypted', envVar: 'TEST_API_KEY' },
      },
      'TestProvider',
    );
  }
}

describe('BaseHttpProviderAdapter.resolveProviderCredentials', () => {
  let prisma: any;
  let config: any;
  let adapter: TestAdapter;

  beforeEach(() => {
    prisma = { providerAccount: { findUnique: jest.fn() } };
    config = { get: jest.fn().mockReturnValue(undefined) };
    adapter = new TestAdapter(config, prisma);
    // The cache is module-level (shared across every adapter instance, by
    // design — see its own comment), so every test here shares 'acc-1'
    // unless cleared first.
    invalidateProviderCredentialsCache('acc-1');
  });

  describe('single-secret shape', () => {
    it('prefers the DB-stored credential over the env var', async () => {
      prisma.providerAccount.findUnique.mockResolvedValue({
        apiKeyEncrypted: 'iv.tag.ct',
      });
      config.get.mockReturnValue('env-value');
      // Real decryption of a non-AES-GCM-shaped string throws — this test
      // only asserts the DB row is consulted and preferred, matching the
      // discipline tellabot/getatext's own credential tests already use.
      await expect(adapter.resolveOne()).rejects.toThrow();
      expect(prisma.providerAccount.findUnique).toHaveBeenCalledWith({
        where: { id: 'acc-1' },
        select: { apiKeyEncrypted: true },
      });
    });

    it('falls back to the env var when no DB row is configured', async () => {
      prisma.providerAccount.findUnique.mockResolvedValue(null);
      config.get.mockImplementation((key: string) =>
        key === 'TEST_API_KEY' ? 'env-value' : undefined,
      );
      await expect(adapter.resolveOne()).resolves.toEqual({
        apiKey: 'env-value',
      });
    });

    it('throws a provider-named error when neither source is configured', async () => {
      prisma.providerAccount.findUnique.mockResolvedValue(null);
      await expect(adapter.resolveOne()).rejects.toThrow(
        'TestProvider credentials are not configured — set them via the admin Providers page, or TEST_API_KEY.',
      );
    });
  });

  describe('two-secret shape', () => {
    it('requires both env vars — one present alone is not enough', async () => {
      prisma.providerAccount.findUnique.mockResolvedValue(null);
      config.get.mockImplementation((key: string) =>
        key === 'TEST_USER' ? 'a-user' : undefined,
      );
      await expect(adapter.resolveTwo()).rejects.toThrow(
        'TestProvider credentials are not configured — set them via the admin Providers page, or TEST_USER/TEST_API_KEY.',
      );
    });

    it('falls back to env only when both env vars are present', async () => {
      prisma.providerAccount.findUnique.mockResolvedValue(null);
      config.get.mockImplementation((key: string) =>
        key === 'TEST_USER'
          ? 'a-user'
          : key === 'TEST_API_KEY'
            ? 'a-key'
            : undefined,
      );
      await expect(adapter.resolveTwo()).resolves.toEqual({
        user: 'a-user',
        api_key: 'a-key',
      });
    });

    it('does not fall through to env when only one of the two DB fields is set (no partial success)', async () => {
      prisma.providerAccount.findUnique.mockResolvedValue({
        apiKeyEncrypted: 'iv.tag.ct',
        apiUsernameEncrypted: null,
      });
      config.get.mockImplementation((key: string) =>
        key === 'TEST_USER'
          ? 'a-user'
          : key === 'TEST_API_KEY'
            ? 'a-key'
            : undefined,
      );
      // A half-populated DB row must not silently mix in the env var for
      // the missing half — it should fall through to requiring env for
      // *both* fields, which it has here, so this actually succeeds via
      // env, proving the DB row's partial value was never used.
      await expect(adapter.resolveTwo()).resolves.toEqual({
        user: 'a-user',
        api_key: 'a-key',
      });
    });
  });

  describe('credential cache', () => {
    it('resolves a second call for the same account from cache, without a second DB query', async () => {
      prisma.providerAccount.findUnique.mockResolvedValue(null);
      config.get.mockImplementation((key: string) =>
        key === 'TEST_API_KEY' ? 'env-value' : undefined,
      );

      await adapter.resolveOne();
      await adapter.resolveOne();

      expect(prisma.providerAccount.findUnique).toHaveBeenCalledTimes(1);
    });

    it('issues a fresh DB query again after invalidateProviderCredentialsCache', async () => {
      prisma.providerAccount.findUnique.mockResolvedValue(null);
      config.get.mockImplementation((key: string) =>
        key === 'TEST_API_KEY' ? 'env-value' : undefined,
      );

      await adapter.resolveOne();
      invalidateProviderCredentialsCache('acc-1');
      await adapter.resolveOne();

      expect(prisma.providerAccount.findUnique).toHaveBeenCalledTimes(2);
    });

    it('does not cache a failed resolution', async () => {
      prisma.providerAccount.findUnique.mockResolvedValue(null);

      await expect(adapter.resolveOne()).rejects.toThrow();
      config.get.mockImplementation((key: string) =>
        key === 'TEST_API_KEY' ? 'env-value' : undefined,
      );
      await expect(adapter.resolveOne()).resolves.toEqual({
        apiKey: 'env-value',
      });
    });
  });
});
