import axios from 'axios';
import { SmsManAdapter } from './sms-man.adapter';
import { invalidateProviderCredentialsCache } from './base-http-provider.adapter';

jest.mock('axios');

/**
 * No spec existed for this adapter before docs/CODE_REVIEW.md M-1 — this
 * covers the getStatus() terminal-state bug it flagged (every non-code
 * response silently mapped to 'waiting', leaving 'cancelled' unreachable)
 * plus baseline coverage for the other methods, matching the style of
 * tellabot.adapter.spec.ts/getatext.adapter.spec.ts.
 */
describe('SmsManAdapter', () => {
  let httpGet: jest.Mock;
  let adapter: SmsManAdapter;

  beforeEach(() => {
    invalidateProviderCredentialsCache('acc-1');
    httpGet = jest.fn();
    (axios.create as jest.Mock).mockReturnValue({ get: httpGet });
    const config = {
      get: jest
        .fn()
        .mockImplementation((key: string, fallback?: string) =>
          key === 'SMS_MAN_API_KEY' ? 'test-token' : fallback,
        ),
    } as any;
    const prisma = {
      providerAccount: { findUnique: jest.fn().mockResolvedValue(null) },
    } as any;
    adapter = new SmsManAdapter(config, prisma);
  });

  describe('getBalanceCents', () => {
    it('converts the decimal-dollar balance to integer cents', async () => {
      httpGet.mockResolvedValue({ data: { balance: '12.34' } });
      await expect(adapter.getBalanceCents('acc-1')).resolves.toBe(1234);
    });

    it('throws when the provider reports an error instead of returning NaN cents', async () => {
      httpGet.mockResolvedValue({
        data: { error_code: 'wrong_token', error_msg: 'Invalid token' },
      });
      await expect(adapter.getBalanceCents('acc-1')).rejects.toThrow(
        'Invalid token',
      );
    });

    it('throws instead of returning NaN cents when balance is missing and there is no error field either', async () => {
      httpGet.mockResolvedValue({ data: {} });
      await expect(adapter.getBalanceCents('acc-1')).rejects.toThrow(
        'unrecognized response',
      );
    });
  });

  describe('getNumber', () => {
    it('returns the assigned number on success', async () => {
      httpGet.mockResolvedValue({
        data: { request_id: '10000001', number: '15302286946' },
      });
      const result = await adapter.getNumber('acc-1', {
        providerServiceCode: 'wa',
      });
      expect(result).toEqual({
        providerActivationId: '10000001',
        phoneNumber: '15302286946',
        costCents: 0,
      });
    });

    it('throws when the provider reports an error', async () => {
      httpGet.mockResolvedValue({
        data: { error_code: 'no_numbers', error_msg: 'No numbers available' },
      });
      await expect(
        adapter.getNumber('acc-1', { providerServiceCode: 'wa' }),
      ).rejects.toThrow('No numbers available');
    });

    it('throws instead of returning a rental with "undefined" fields when the response has neither an error nor request_id/number', async () => {
      // A differently-shaped error, a proxy/CDN error page parsed as JSON,
      // or an API change — absence of error_code/error_msg alone doesn't
      // prove success.
      httpGet.mockResolvedValue({ data: {} });
      await expect(
        adapter.getNumber('acc-1', { providerServiceCode: 'wa' }),
      ).rejects.toThrow('unrecognized response');
    });

    it('uses the caller-supplied countryCode over the configured default', async () => {
      httpGet.mockResolvedValue({
        data: { request_id: '1', number: '15551234567' },
      });
      await adapter.getNumber('acc-1', {
        providerServiceCode: 'wa',
        countryCode: '5',
      });
      expect(httpGet).toHaveBeenCalledWith('/get-number', {
        params: { token: 'test-token', application_id: 'wa', country_id: '5' },
      });
    });

    it('falls back to the configured SMS_MAN_COUNTRY_ID when no countryCode is given', async () => {
      httpGet.mockResolvedValue({
        data: { request_id: '1', number: '15551234567' },
      });
      await adapter.getNumber('acc-1', { providerServiceCode: 'wa' });
      expect(httpGet).toHaveBeenCalledWith('/get-number', {
        params: { token: 'test-token', application_id: 'wa', country_id: '12' },
      });
    });
  });

  describe('getCountryList', () => {
    it('maps the real /countries response shape to ProviderCountryEntry', async () => {
      httpGet.mockResolvedValue({
        data: [
          { id: 0, title: 'Russia' },
          { id: 5, title: 'USA' },
        ],
      });
      await expect(adapter.getCountryList('acc-1')).resolves.toEqual([
        { code: '0', name: 'Russia' },
        { code: '5', name: 'USA' },
      ]);
      expect(httpGet).toHaveBeenCalledWith('/countries', {
        params: { token: 'test-token' },
      });
    });

    it('returns an empty list rather than throwing on an unexpected response shape', async () => {
      httpGet.mockResolvedValue({ data: { error_code: 'wrong_token' } });
      await expect(adapter.getCountryList('acc-1')).resolves.toEqual([]);
    });
  });

  describe('getStatus', () => {
    it('reports received with the code once sms_code is present', async () => {
      httpGet.mockResolvedValue({
        data: { sms_code: '123456', sms_text: 'Your code is 123456' },
      });
      await expect(adapter.getStatus('acc-1', '10000001')).resolves.toEqual({
        status: 'received',
        code: '123456',
        fullText: 'Your code is 123456',
      });
    });

    it('reports waiting on the documented "still waiting" signal (error_code: wait_sms)', async () => {
      httpGet.mockResolvedValue({ data: { error_code: 'wait_sms' } });
      await expect(adapter.getStatus('acc-1', '10000001')).resolves.toEqual({
        status: 'waiting',
        code: null,
      });
    });

    // The actual bug (M-1): every non-code response used to satisfy
    // `error_code === 'wait_sms' || !data.sms_code`, since the second half
    // is always true once the `received` branch has already failed —
    // making every other terminal state (cancelled, expired, whatever
    // SMS-Man actually reports) silently map to 'waiting' too, so a
    // genuinely closed activation would be polled until this app's own
    // expiresAt instead of being closed promptly.
    it('reports cancelled for any other error_code, not waiting', async () => {
      httpGet.mockResolvedValue({ data: { error_code: 'no_activation' } });
      await expect(adapter.getStatus('acc-1', '10000001')).resolves.toEqual({
        status: 'cancelled',
        code: null,
      });
    });

    it('reports cancelled when there is no sms_code and no error_code at all', async () => {
      httpGet.mockResolvedValue({ data: {} });
      await expect(adapter.getStatus('acc-1', '10000001')).resolves.toEqual({
        status: 'cancelled',
        code: null,
      });
    });
  });

  describe('cancel', () => {
    it('sends status=8 and does not throw on a provider-side failure', async () => {
      httpGet.mockRejectedValue(new Error('network error'));
      await expect(
        adapter.cancel('acc-1', '10000001'),
      ).resolves.toBeUndefined();
      expect(httpGet).toHaveBeenCalledWith('/set-status', {
        params: { token: 'test-token', request_id: '10000001', status: 8 },
      });
    });
  });
});
