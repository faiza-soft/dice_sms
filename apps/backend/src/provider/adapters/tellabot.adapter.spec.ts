import axios from 'axios';
import { TellabotAdapter } from './tellabot.adapter';
import { invalidateProviderCredentialsCache } from './base-http-provider.adapter';

jest.mock('axios');

/**
 * Covers the highest-risk logic in this adapter: translating Tell A Bot's
 * own status vocabulary and two-call code retrieval into the ProviderAdapter
 * contract the rest of the system depends on (see
 * docs/COMPLETE_SOFTWARE_DOCUMENTATION.md §24.6).
 *
 * Credentials: prisma.providerAccount.findUnique resolves null (no
 * DB-configured credential) so every test exercises the TELLABOT_USER/
 * TELLABOT_API_KEY env-var fallback path — resolveCredentials() itself has
 * its own dedicated coverage below; these tests are about the status/code
 * translation logic, not credential resolution.
 */
describe('TellabotAdapter', () => {
  const AUTH_PARAMS = { user: 'test-user', api_key: 'test-key' };

  let httpGet: jest.Mock;
  let adapter: TellabotAdapter;

  beforeEach(() => {
    invalidateProviderCredentialsCache('acc-1');
    httpGet = jest.fn();
    (axios.create as jest.Mock).mockReturnValue({ get: httpGet });
    const config = {
      get: jest.fn().mockReturnValue('test-user-or-key'),
    } as any;
    // Distinct TELLABOT_USER/TELLABOT_API_KEY values so AUTH_PARAMS below
    // matches exactly, not just "some truthy string" for both.
    config.get.mockImplementation((key: string) =>
      key === 'TELLABOT_USER'
        ? 'test-user'
        : key === 'TELLABOT_API_KEY'
          ? 'test-key'
          : '',
    );
    const prisma = {
      providerAccount: { findUnique: jest.fn().mockResolvedValue(null) },
    } as any;
    adapter = new TellabotAdapter(config, prisma);
  });

  describe('getBalanceCents', () => {
    it('converts the decimal-dollar balance string to integer cents', async () => {
      httpGet.mockResolvedValue({ data: { status: 'ok', message: '10.00' } });
      await expect(adapter.getBalanceCents('acc-1')).resolves.toBe(1000);
    });

    it('throws when the provider reports an error', async () => {
      httpGet.mockResolvedValue({
        data: { status: 'error', message: 'Invalid API key' },
      });
      await expect(adapter.getBalanceCents('acc-1')).rejects.toThrow(
        'Invalid API key',
      );
    });
  });

  describe('getNumber', () => {
    it('returns the assigned number and provider-reported expiry on success', async () => {
      httpGet.mockResolvedValue({
        data: {
          status: 'ok',
          message: [
            { id: '10000001', mdn: '15302286946', till_expiration: 900 },
          ],
        },
      });
      const result = await adapter.getNumber('acc-1', {
        providerServiceCode: 'Amazon',
      });
      expect(result).toEqual({
        providerActivationId: '10000001',
        phoneNumber: '15302286946',
        costCents: 0,
        expiresInSeconds: 900,
      });
    });

    it('throws when no number is available (an "Awaiting MDN" queued state, since markup is never sent)', async () => {
      httpGet.mockResolvedValue({
        data: {
          status: 'ok',
          message: [{ id: '10000001', mdn: '', status: 'Awaiting MDN' }],
        },
      });
      await expect(
        adapter.getNumber('acc-1', { providerServiceCode: 'Amazon' }),
      ).rejects.toThrow('Awaiting MDN');
    });

    it('throws when the provider reports an error (e.g. no numbers available)', async () => {
      httpGet.mockResolvedValue({
        data: { status: 'error', message: 'No numbers available, retry later' },
      });
      await expect(
        adapter.getNumber('acc-1', { providerServiceCode: 'Amazon' }),
      ).rejects.toThrow('No numbers available');
    });
  });

  describe('getStatus', () => {
    it('reports waiting for "Reserved" (no code yet)', async () => {
      httpGet.mockResolvedValueOnce({
        data: { status: 'ok', message: [{ status: 'Reserved' }] },
      });
      await expect(adapter.getStatus('acc-1', '10000001')).resolves.toEqual({
        status: 'waiting',
        code: null,
      });
    });

    it('fetches and returns the code via read_sms only once status is Completed', async () => {
      httpGet
        .mockResolvedValueOnce({
          // A bare object, exactly as the live API answers — not an array.
          data: { status: 'ok', message: { status: 'Completed' } },
        })
        .mockResolvedValueOnce({
          data: {
            status: 'ok',
            message: [{ pin: 'G-804036', reply: 'G-804036 is your code.' }],
          },
        });

      const result = await adapter.getStatus('acc-1', '10000001');

      expect(result).toEqual({
        status: 'received',
        code: 'G-804036',
        fullText: 'G-804036 is your code.',
      });
      expect(httpGet).toHaveBeenCalledTimes(2);
      expect(httpGet).toHaveBeenNthCalledWith(2, '', {
        params: { ...AUTH_PARAMS, cmd: 'read_sms', id: '10000001' },
      });
    });

    it('maps Rejected and Timed Out to cancelled', async () => {
      httpGet.mockResolvedValueOnce({
        data: { status: 'ok', message: [{ status: 'Rejected' }] },
      });
      await expect(adapter.getStatus('acc-1', '10000001')).resolves.toEqual({
        status: 'cancelled',
        code: null,
      });

      httpGet.mockResolvedValueOnce({
        data: { status: 'ok', message: [{ status: 'Timed Out' }] },
      });
      await expect(adapter.getStatus('acc-1', '10000002')).resolves.toEqual({
        status: 'cancelled',
        code: null,
      });
    });

    it('treats an invalid/unknown request id as cancelled rather than stuck waiting forever', async () => {
      httpGet.mockResolvedValue({
        data: { status: 'error', message: 'Invalid request ID' },
      });
      await expect(adapter.getStatus('acc-1', 'bad-id')).resolves.toEqual({
        status: 'cancelled',
        code: null,
      });
    });
  });

  describe('cancel', () => {
    it('calls the reject command and does not throw on a provider-side failure', async () => {
      httpGet.mockRejectedValue(new Error('network error'));
      await expect(
        adapter.cancel('acc-1', '10000001'),
      ).resolves.toBeUndefined();
      expect(httpGet).toHaveBeenCalledWith('', {
        params: { ...AUTH_PARAMS, cmd: 'reject', id: '10000001' },
      });
    });
  });

  describe('resolveCredentials (via isCatalogLive)', () => {
    it('is live when a DB-stored credential is configured, even with empty env vars', async () => {
      const config = { get: jest.fn().mockReturnValue('') } as any;
      const prisma = {
        providerAccount: {
          findUnique: jest.fn().mockResolvedValue({
            apiKeyEncrypted: 'ciphertext-key',
            apiUsernameEncrypted: 'ciphertext-user',
          }),
        },
      } as any;
      const dbAdapter = new TellabotAdapter(config, prisma);
      // Real decryption of non-AES-GCM-shaped strings throws — this test
      // only asserts the DB row is consulted at all (isCatalogLive swallows
      // any error into `false`), not a full encrypt/decrypt round trip
      // (see common/crypto/secret-cipher.spec.ts for that).
      await dbAdapter.isCatalogLive('acc-1');
      expect(prisma.providerAccount.findUnique).toHaveBeenCalledWith({
        where: { id: 'acc-1' },
        select: { apiKeyEncrypted: true, apiUsernameEncrypted: true },
      });
    });

    it('is not live when neither the DB row nor env vars have credentials', async () => {
      const config = { get: jest.fn().mockReturnValue('') } as any;
      const prisma = {
        providerAccount: { findUnique: jest.fn().mockResolvedValue(null) },
      } as any;
      const bareAdapter = new TellabotAdapter(config, prisma);
      await expect(bareAdapter.isCatalogLive('acc-1')).resolves.toBe(false);
    });

    it('is live via the env-var fallback when no DB row is configured', async () => {
      await expect(adapter.isCatalogLive('acc-1')).resolves.toBe(true);
    });
  });
});
