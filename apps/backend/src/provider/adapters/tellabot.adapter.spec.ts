import axios from 'axios';
import { TellabotAdapter } from './tellabot.adapter';

jest.mock('axios');

/**
 * Covers the highest-risk logic in this adapter: translating Tell A Bot's
 * own status vocabulary and two-call code retrieval into the ProviderAdapter
 * contract the rest of the system depends on (see
 * docs/COMPLETE_SOFTWARE_DOCUMENTATION.md §24.6).
 */
describe('TellabotAdapter', () => {
  let httpGet: jest.Mock;
  let adapter: TellabotAdapter;

  beforeEach(() => {
    httpGet = jest.fn();
    (axios.create as jest.Mock).mockReturnValue({ get: httpGet });
    const config = { get: jest.fn().mockReturnValue('') } as any;
    adapter = new TellabotAdapter(config);
  });

  describe('getBalanceCents', () => {
    it('converts the decimal-dollar balance string to integer cents', async () => {
      httpGet.mockResolvedValue({ data: { status: 'ok', message: '10.00' } });
      await expect(adapter.getBalanceCents()).resolves.toBe(1000);
    });

    it('throws when the provider reports an error', async () => {
      httpGet.mockResolvedValue({ data: { status: 'error', message: 'Invalid API key' } });
      await expect(adapter.getBalanceCents()).rejects.toThrow('Invalid API key');
    });
  });

  describe('getNumber', () => {
    it('returns the assigned number and provider-reported expiry on success', async () => {
      httpGet.mockResolvedValue({
        data: {
          status: 'ok',
          message: [{ id: '10000001', mdn: '15302286946', till_expiration: 900 }],
        },
      });
      const result = await adapter.getNumber({ providerServiceCode: 'Amazon' });
      expect(result).toEqual({
        providerActivationId: '10000001',
        phoneNumber: '15302286946',
        costCents: 0,
        expiresInSeconds: 900,
      });
    });

    it('throws when no number is available (an "Awaiting MDN" queued state, since markup is never sent)', async () => {
      httpGet.mockResolvedValue({
        data: { status: 'ok', message: [{ id: '10000001', mdn: '', status: 'Awaiting MDN' }] },
      });
      await expect(adapter.getNumber({ providerServiceCode: 'Amazon' })).rejects.toThrow('Awaiting MDN');
    });

    it('throws when the provider reports an error (e.g. no numbers available)', async () => {
      httpGet.mockResolvedValue({ data: { status: 'error', message: 'No numbers available, retry later' } });
      await expect(adapter.getNumber({ providerServiceCode: 'Amazon' })).rejects.toThrow('No numbers available');
    });
  });

  describe('getStatus', () => {
    it('reports waiting for "Reserved" (no code yet)', async () => {
      httpGet.mockResolvedValueOnce({ data: { status: 'ok', message: [{ status: 'Reserved' }] } });
      await expect(adapter.getStatus('10000001')).resolves.toEqual({ status: 'waiting', code: null });
    });

    it('fetches and returns the code via read_sms only once status is Completed', async () => {
      httpGet
        .mockResolvedValueOnce({ data: { status: 'ok', message: [{ status: 'Completed' }] } })
        .mockResolvedValueOnce({
          data: { status: 'ok', message: [{ pin: 'G-804036', reply: 'G-804036 is your code.' }] },
        });

      const result = await adapter.getStatus('10000001');

      expect(result).toEqual({ status: 'received', code: 'G-804036', fullText: 'G-804036 is your code.' });
      expect(httpGet).toHaveBeenCalledTimes(2);
      expect(httpGet).toHaveBeenNthCalledWith(2, '', { params: { cmd: 'read_sms', id: '10000001' } });
    });

    it('maps Rejected and Timed Out to cancelled', async () => {
      httpGet.mockResolvedValueOnce({ data: { status: 'ok', message: [{ status: 'Rejected' }] } });
      await expect(adapter.getStatus('10000001')).resolves.toEqual({ status: 'cancelled', code: null });

      httpGet.mockResolvedValueOnce({ data: { status: 'ok', message: [{ status: 'Timed Out' }] } });
      await expect(adapter.getStatus('10000002')).resolves.toEqual({ status: 'cancelled', code: null });
    });

    it('treats an invalid/unknown request id as cancelled rather than stuck waiting forever', async () => {
      httpGet.mockResolvedValue({ data: { status: 'error', message: 'Invalid request ID' } });
      await expect(adapter.getStatus('bad-id')).resolves.toEqual({ status: 'cancelled', code: null });
    });
  });

  describe('cancel', () => {
    it('calls the reject command and does not throw on a provider-side failure', async () => {
      httpGet.mockRejectedValue(new Error('network error'));
      await expect(adapter.cancel('10000001')).resolves.toBeUndefined();
      expect(httpGet).toHaveBeenCalledWith('', { params: { cmd: 'reject', id: '10000001' } });
    });
  });
});
