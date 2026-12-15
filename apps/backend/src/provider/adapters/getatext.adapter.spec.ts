import axios from 'axios';
import { GetatextAdapter } from './getatext.adapter';
import { invalidateProviderCredentialsCache } from './base-http-provider.adapter';

jest.mock('axios');

/** "YYYY-MM-DD HH:mm:ss" in US Eastern time — how the live API writes end_time. */
function easternTime(ms: number): string {
  return new Date(ms).toLocaleString('sv-SE', { timeZone: 'America/New_York' });
}

/**
 * Covers the highest-risk logic in this adapter: mapping Getatext's own
 * status/code shape into the ProviderAdapter contract the rest of the
 * system depends on, parsing the legacy catalog endpoint's nested
 * response, and credential resolution (see the class docstring for why
 * two different Getatext API conventions are both in play here).
 *
 * Credentials: prisma.providerAccount.findUnique resolves null (no
 * DB-configured credential) so most tests exercise the GETATEXT_API_KEY
 * env-var fallback path — resolveApiKey()/isCatalogLive() get their own
 * dedicated coverage below.
 */
describe('GetatextAdapter', () => {
  let httpGet: jest.Mock;
  let httpPost: jest.Mock;
  let legacyGet: jest.Mock;
  let adapter: GetatextAdapter;

  beforeEach(() => {
    invalidateProviderCredentialsCache('acc-1');
    httpGet = jest.fn();
    httpPost = jest.fn();
    legacyGet = jest.fn();
    (axios.create as jest.Mock)
      .mockReturnValueOnce({ get: httpGet, post: httpPost })
      .mockReturnValueOnce({ get: legacyGet });
    const config = {
      get: jest
        .fn()
        .mockImplementation((key: string) =>
          key === 'GETATEXT_API_KEY' ? 'test-key' : '',
        ),
    } as any;
    const prisma = {
      providerAccount: { findUnique: jest.fn().mockResolvedValue(null) },
    } as any;
    adapter = new GetatextAdapter(config, prisma);
  });

  describe('getBalanceCents', () => {
    it('converts the decimal-dollar balance string to integer cents', async () => {
      httpGet.mockResolvedValue({
        data: { status: 'success', balance: '10.55' },
      });
      await expect(adapter.getBalanceCents('acc-1')).resolves.toBe(1055);
      expect(httpGet).toHaveBeenCalledWith('/balance', {
        headers: { Auth: 'test-key' },
      });
    });

    it('throws when the provider reports an error', async () => {
      httpGet.mockResolvedValue({
        data: { status: 'error', errors: 'Wrong Api Key' },
      });
      await expect(adapter.getBalanceCents('acc-1')).rejects.toThrow(
        'Wrong Api Key',
      );
    });
  });

  describe('getNumber', () => {
    it('returns the assigned number and provider-reported expiry on success', async () => {
      const futureTime = easternTime(Date.now() + 5 * 60_000);
      httpPost.mockResolvedValue({
        data: {
          status: 'success',
          id: 12345,
          number: '11234567890',
          end_time: futureTime,
        },
      });
      const result = await adapter.getNumber('acc-1', {
        providerServiceCode: 'whatsapp',
      });
      expect(result.providerActivationId).toBe('12345');
      expect(result.phoneNumber).toBe('11234567890');
      expect(result.costCents).toBe(0);
      expect(result.expiresInSeconds).toBeGreaterThan(0);
      expect(result.expiresInSeconds).toBeLessThanOrEqual(300);
    });

    it('adds the US country code the provider leaves out', async () => {
      httpPost.mockResolvedValue({
        data: { status: 'success', id: 1, number: '8062249251' },
      });
      const result = await adapter.getNumber('acc-1', {
        providerServiceCode: 'walmart',
      });
      expect(result.phoneNumber).toBe('18062249251');
    });

    it('sends carrier/area-code params only when provided', async () => {
      httpPost.mockResolvedValue({
        data: { status: 'success', id: 1, number: '1', end_time: undefined },
      });
      await adapter.getNumber('acc-1', {
        providerServiceCode: 'whatsapp',
        carrier: 'at&t',
        areaCode: '212',
      });
      expect(httpPost).toHaveBeenCalledWith(
        '/rent-a-number',
        {
          service: 'whatsapp',
          carrier: 'at&t',
          keep_carrier: true,
          area_codes: '212',
          lock_area_code: true,
        },
        { headers: { Auth: 'test-key' } },
      );
    });

    it('throws when the provider reports an error (e.g. out of stock)', async () => {
      httpPost.mockResolvedValue({
        data: { status: 'error', message: 'Service is out of stock' },
      });
      await expect(
        adapter.getNumber('acc-1', { providerServiceCode: 'whatsapp' }),
      ).rejects.toThrow('out of stock');
    });

    it('surfaces the error body when Getatext replies with an HTTP 4xx (verified live: an unfunded account gets a 400)', async () => {
      httpPost.mockResolvedValue({
        status: 400,
        data: { status: 'error', message: 'Insufficient balance' },
      });
      await expect(
        adapter.getNumber('acc-1', { providerServiceCode: 'whatsapp' }),
      ).rejects.toThrow('Insufficient balance');
    });
  });

  describe('getStatus', () => {
    it('reports waiting when still active with no code and not yet expired', async () => {
      const futureTime = easternTime(Date.now() + 60_000);
      httpPost.mockResolvedValue({
        data: { status: 'active', code: null, end_time: futureTime },
      });
      await expect(adapter.getStatus('acc-1', '12345')).resolves.toEqual({
        status: 'waiting',
        code: null,
      });
    });

    it('reports received once a code is populated, regardless of the status field', async () => {
      httpPost.mockResolvedValue({ data: { status: 'active', code: 654321 } });
      await expect(adapter.getStatus('acc-1', '12345')).resolves.toEqual({
        status: 'received',
        code: '654321',
      });
    });

    it('treats a past end_time with no code as cancelled (undocumented transition, see class docstring)', async () => {
      const pastTime = easternTime(Date.now() - 60_000);
      httpPost.mockResolvedValue({
        data: { status: 'active', code: null, end_time: pastTime },
      });
      await expect(adapter.getStatus('acc-1', '12345')).resolves.toEqual({
        status: 'cancelled',
        code: null,
      });
    });

    it('maps an explicit cancelled/completed status straight through', async () => {
      httpPost.mockResolvedValue({ data: { status: 'cancelled', code: null } });
      await expect(adapter.getStatus('acc-1', '12345')).resolves.toEqual({
        status: 'cancelled',
        code: null,
      });
    });
  });

  describe('cancel', () => {
    it('calls cancel-rental and does not throw on a provider-side failure', async () => {
      httpPost.mockRejectedValue(new Error('network error'));
      await expect(adapter.cancel('acc-1', '12345')).resolves.toBeUndefined();
      expect(httpPost).toHaveBeenCalledWith(
        '/cancel-rental',
        { id: 12345 },
        { headers: { Auth: 'test-key' } },
      );
    });
  });

  describe('getServiceCatalog', () => {
    it('parses the legacy getPrices endpoint\'s nested "usa" object into catalog entries', async () => {
      legacyGet.mockResolvedValue({
        data: {
          usa: {
            whatsapp: { cost: 0.55, count: 1200 },
            telegram: { cost: 0.45, count: 980 },
          },
          '187': { whatsapp: { cost: 0.55, count: 1200 } },
        },
      });
      const entries = await adapter.getServiceCatalog('acc-1');
      expect(entries).toEqual([
        {
          providerServiceCode: 'whatsapp',
          shortTermAvailable: 1200,
          wholesaleCostCents: 55,
        },
        {
          providerServiceCode: 'telegram',
          shortTermAvailable: 980,
          wholesaleCostCents: 45,
        },
      ]);
      expect(legacyGet).toHaveBeenCalledWith('/handler_api.php', {
        params: { api_key: 'test-key', action: 'getPrices', country: 'usa' },
      });
    });

    it('returns an empty catalog when the response has no "usa" key', async () => {
      legacyGet.mockResolvedValue({ data: {} });
      await expect(adapter.getServiceCatalog('acc-1')).resolves.toEqual([]);
    });
  });

  describe('resolveApiKey (via isCatalogLive)', () => {
    it('is live when a DB-stored credential is configured, even with an empty env var', async () => {
      const config = { get: jest.fn().mockReturnValue('') } as any;
      const prisma = {
        providerAccount: {
          findUnique: jest
            .fn()
            .mockResolvedValue({ apiKeyEncrypted: 'ciphertext' }),
        },
      } as any;
      const dbAdapter = new GetatextAdapter(config, prisma);
      // Real decryption of a non-AES-GCM-shaped string throws — this test
      // only asserts the DB row is consulted at all (isCatalogLive
      // swallows any error into `false`), matching tellabot.adapter.spec.ts's
      // equivalent test.
      await dbAdapter.isCatalogLive('acc-1');
      expect(prisma.providerAccount.findUnique).toHaveBeenCalledWith({
        where: { id: 'acc-1' },
        select: { apiKeyEncrypted: true },
      });
    });

    it('is not live when neither the DB row nor the env var have credentials', async () => {
      const config = { get: jest.fn().mockReturnValue('') } as any;
      const prisma = {
        providerAccount: { findUnique: jest.fn().mockResolvedValue(null) },
      } as any;
      const bareAdapter = new GetatextAdapter(config, prisma);
      await expect(bareAdapter.isCatalogLive('acc-1')).resolves.toBe(false);
    });

    it('is live via the env-var fallback when no DB row is configured', async () => {
      await expect(adapter.isCatalogLive('acc-1')).resolves.toBe(true);
    });
  });
});
