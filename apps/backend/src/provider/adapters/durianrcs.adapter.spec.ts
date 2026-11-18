import axios from 'axios';
import { DurianRcsAdapter } from './durianrcs.adapter';
import { invalidateProviderCredentialsCache } from './base-http-provider.adapter';

jest.mock('axios');

/**
 * Covers the highest-risk logic in this adapter: the composite
 * "pid:phoneNumber" providerActivationId split in getStatus/cancel,
 * getMsg's waiting (908/407) / received (200) / terminal mapping (getStatus
 * calls getMsg directly rather than Durian's own getStatus endpoint — see
 * the class docstring), and credential resolution.
 *
 * Credentials: prisma.providerAccount.findUnique resolves null (no
 * DB-configured credential) so tests exercise the DURIANRCS_NAME /
 * DURIANRCS_API_KEY env-var fallback path.
 */
describe('DurianRcsAdapter', () => {
  let httpGet: jest.Mock;
  let adapter: DurianRcsAdapter;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test double, same `as any` idiom as every other adapter spec's prisma mock
  let prisma: any;

  beforeEach(() => {
    invalidateProviderCredentialsCache('acc-1');
    httpGet = jest.fn();
    (axios.create as jest.Mock).mockReturnValueOnce({ get: httpGet });
    const config = {
      get: jest.fn().mockImplementation((key: string, fallback?: string) => {
        if (key === 'DURIANRCS_NAME') return 'testuser';
        if (key === 'DURIANRCS_API_KEY') return 'testkey';
        if (key === 'DURIANRCS_COUNTRY_CODE') return 'us';
        return fallback ?? '';
      }),
    } as any;
    prisma = {
      providerAccount: { findUnique: jest.fn().mockResolvedValue(null) },
      siteSetting: {
        upsert: jest.fn().mockResolvedValue({ durianCreditsPerDollar: 680 }),
      },
    };
    adapter = new DurianRcsAdapter(config, prisma);
  });

  describe('getBalanceCents', () => {
    it('converts the credit score to cents using SiteSetting.durianCreditsPerDollar (default 680)', async () => {
      httpGet.mockResolvedValue({
        data: {
          code: 200,
          msg: 'Success',
          // A real top-up reported here — 17,020 credits, not $17,020.
          data: {
            username: 'testuser',
            score: '17020',
            create_date: '2020-09-09',
          },
        },
      });
      // round(17020 * 100 / 680) = round(2502.94...) = 2503 cents ($25.03).
      await expect(adapter.getBalanceCents('acc-1')).resolves.toBe(2503);
      expect(httpGet).toHaveBeenCalledWith('/getUserInfo', {
        params: { name: 'testuser', ApiKey: 'testkey' },
      });
      expect(prisma.siteSetting.upsert).toHaveBeenCalled();
    });

    it('uses an admin-customized durianCreditsPerDollar rate instead of the default', async () => {
      prisma.siteSetting.upsert.mockResolvedValue({
        durianCreditsPerDollar: 1000,
      });
      httpGet.mockResolvedValue({
        data: { code: 200, msg: 'Success', data: { score: '5000' } },
      });
      // round(5000 * 100 / 1000) = 500 cents ($5.00).
      await expect(adapter.getBalanceCents('acc-1')).resolves.toBe(500);
    });

    it('throws when the provider reports an error', async () => {
      httpGet.mockResolvedValue({
        data: { code: 401, msg: 'Incorrect username or ApiKey', data: '' },
      });
      await expect(adapter.getBalanceCents('acc-1')).rejects.toThrow(
        'Incorrect username or ApiKey',
      );
    });
  });

  describe('getNumber', () => {
    it('returns a composite providerActivationId of pid:phoneNumber', async () => {
      httpGet.mockResolvedValue({
        data: { code: 200, msg: 'Success', data: '8801700000000' },
      });
      const result = await adapter.getNumber('acc-1', {
        providerServiceCode: '1',
      });
      expect(result).toEqual({
        providerActivationId: '1:8801700000000',
        phoneNumber: '8801700000000',
        costCents: 0,
      });
      expect(httpGet).toHaveBeenCalledWith('/getMobile', {
        params: {
          name: 'testuser',
          ApiKey: 'testkey',
          cuy: 'us',
          pid: '1',
          num: 1,
          noblack: 0,
          serial: '2',
          secret_key: 'null',
          vip: 'null',
        },
      });
    });

    it('takes the first entry when data is an array', async () => {
      httpGet.mockResolvedValue({
        data: {
          code: 200,
          msg: 'Success',
          data: ['8801700000000', '8801700000001'],
        },
      });
      const result = await adapter.getNumber('acc-1', {
        providerServiceCode: '1',
      });
      expect(result.phoneNumber).toBe('8801700000000');
    });

    it('throws on a non-200 code', async () => {
      httpGet.mockResolvedValue({
        data: {
          code: 403,
          msg: 'Insufficient credits balance, please recharge to continue',
          data: '',
        },
      });
      await expect(
        adapter.getNumber('acc-1', { providerServiceCode: '1' }),
      ).rejects.toThrow('Insufficient credits balance');
    });

    it('uses the caller-supplied countryCode over the configured DURIANRCS_COUNTRY_CODE', async () => {
      httpGet.mockResolvedValue({
        data: { code: 200, msg: 'Success', data: '8801700000000' },
      });
      await adapter.getNumber('acc-1', {
        providerServiceCode: '1',
        countryCode: 'th',
      });
      expect(httpGet).toHaveBeenCalledWith('/getMobile', {
        params: expect.objectContaining({ cuy: 'th' }),
      });
    });
  });

  describe('getCountryList', () => {
    it("maps getCountryPhoneNum's us entry to a ProviderCountryEntry and drops every other country", async () => {
      httpGet.mockResolvedValue({
        data: {
          code: 200,
          msg: 'Success',
          data: { us: 144, th: 311 },
        },
      });
      await expect(adapter.getCountryList('acc-1', '1')).resolves.toEqual([
        { code: 'us', name: 'United States', availableCount: 144 },
      ]);
      expect(httpGet).toHaveBeenCalledWith('/getCountryPhoneNum', {
        params: {
          name: 'testuser',
          ApiKey: 'testkey',
          pid: '1',
          vip: 'null',
        },
      });
    });

    it('drops a non-us country even when it has real stock', async () => {
      httpGet.mockResolvedValue({
        data: { code: 200, msg: 'Success', data: { th: 311, in: 1257 } },
      });
      await expect(adapter.getCountryList('acc-1', '1')).resolves.toEqual([]);
    });

    it('drops countries with zero stock', async () => {
      httpGet.mockResolvedValue({
        data: { code: 200, msg: 'Success', data: { us: 144, hr: 0 } },
      });
      await expect(adapter.getCountryList('acc-1', '1')).resolves.toEqual([
        { code: 'us', name: 'United States', availableCount: 144 },
      ]);
    });

    it('returns an empty list on a non-200 response rather than throwing', async () => {
      httpGet.mockResolvedValue({
        data: { code: 400, msg: 'Account is blocked', data: '' },
      });
      await expect(adapter.getCountryList('acc-1', '1')).resolves.toEqual([]);
    });
  });

  describe('getStatus', () => {
    it('maps getMsg code:908 (SMS not found, try again later) to waiting', async () => {
      httpGet.mockResolvedValue({
        data: {
          code: 908,
          msg: 'SMS not found. Please try again later',
          data: '',
        },
      });
      await expect(
        adapter.getStatus('acc-1', '1:+5517384170'),
      ).resolves.toEqual({
        status: 'waiting',
        code: null,
      });
      expect(httpGet).toHaveBeenCalledWith('/getMsg', {
        params: {
          name: 'testuser',
          ApiKey: 'testkey',
          pid: '1',
          pn: '+5517384170',
          serial: '2',
        },
      });
    });

    it('maps getMsg code:407 (refresh and retry) to waiting', async () => {
      httpGet.mockResolvedValue({
        data: {
          code: 407,
          msg: 'Access to all SMS, API requests refresh and retry',
          data: '',
        },
      });
      await expect(
        adapter.getStatus('acc-1', '1:+5517384170'),
      ).resolves.toEqual({
        status: 'waiting',
        code: null,
      });
    });

    it('maps getMsg code:405 (failed to receive SMS) to cancelled, not waiting', async () => {
      httpGet.mockResolvedValue({
        data: { code: 405, msg: 'Failed to receive SMS', data: '' },
      });
      await expect(
        adapter.getStatus('acc-1', '1:+5517384170'),
      ).resolves.toEqual({
        status: 'cancelled',
        code: null,
      });
    });

    it('maps getMsg code:200 to received with the code', async () => {
      httpGet.mockResolvedValue({
        data: { code: 200, msg: 'Success', data: '123456' },
      });
      await expect(
        adapter.getStatus('acc-1', '1:+5517384170'),
      ).resolves.toEqual({
        status: 'received',
        code: '123456',
      });
    });

    it('maps any other error code to cancelled', async () => {
      httpGet.mockResolvedValue({
        data: { code: 400, msg: 'Account is blocked', data: '' },
      });
      await expect(
        adapter.getStatus('acc-1', '1:+5517384170'),
      ).resolves.toEqual({
        status: 'cancelled',
        code: null,
      });
    });

    it('splits the composite id into pid and pn correctly', async () => {
      httpGet.mockResolvedValue({ data: { code: 908, msg: '', data: '' } });
      await adapter.getStatus('acc-1', '42:+15550001234');
      expect(httpGet).toHaveBeenCalledWith('/getMsg', {
        params: expect.objectContaining({ pid: '42', pn: '+15550001234' }),
      });
    });
  });

  describe('cancel', () => {
    it('calls passMobile with the split pid/pn', async () => {
      httpGet.mockResolvedValue({
        data: { code: 200, msg: 'Success', data: '' },
      });
      await adapter.cancel('acc-1', '1:+5517384170');
      expect(httpGet).toHaveBeenCalledWith('/passMobile', {
        params: {
          name: 'testuser',
          ApiKey: 'testkey',
          pid: '1',
          pn: '+5517384170',
          serial: '2',
        },
      });
    });

    it('swallows a thrown error instead of propagating it', async () => {
      httpGet.mockRejectedValue(new Error('network error'));
      await expect(
        adapter.cancel('acc-1', '1:+5517384170'),
      ).resolves.toBeUndefined();
    });
  });

  it("polls no faster than Durian's documented once-per-15-seconds", () => {
    expect(adapter.pollIntervalMs).toBe(15_000);
  });

  it('does not support long-term rentals — numbers release automatically after 5 minutes', () => {
    expect(adapter.supportsLongTerm).toBe(false);
  });

  describe('resolveCredentials (via isCatalogLive)', () => {
    it('resolves true when env vars are configured', async () => {
      await expect(adapter.isCatalogLive('acc-1')).resolves.toBe(true);
    });

    it('resolves false when neither DB nor env vars are configured', async () => {
      httpGet.mockReset();
      (axios.create as jest.Mock).mockReturnValueOnce({ get: jest.fn() });
      const emptyConfig = { get: jest.fn().mockReturnValue('') } as any;
      const emptyPrisma = {
        providerAccount: { findUnique: jest.fn().mockResolvedValue(null) },
      } as any;
      const unconfigured = new DurianRcsAdapter(emptyConfig, emptyPrisma);
      await expect(unconfigured.isCatalogLive('acc-1')).resolves.toBe(false);
    });
  });
});
