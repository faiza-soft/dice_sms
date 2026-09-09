import { createHmac } from 'crypto';
import { WebhookDeliveryService } from './webhook-delivery.service';
import { assertPublicWebhookUrl } from './ssrf-guard';

jest.mock('./ssrf-guard');

/**
 * deliver() already wraps every failure mode (SSRF-blocked, network error,
 * timeout, non-2xx) in its own try/catch and returns a clean {ok, error}
 * shape rather than throwing — this suite mainly confirms that's actually
 * true for each case, plus the HMAC signature shape webhook consumers rely
 * on to verify a delivery is genuine.
 */
describe('WebhookDeliveryService', () => {
  let service: WebhookDeliveryService;
  let fetchMock: jest.Mock;
  const mockAssertPublicWebhookUrl = assertPublicWebhookUrl as jest.Mock;

  beforeEach(() => {
    service = new WebhookDeliveryService();
    mockAssertPublicWebhookUrl.mockReset().mockResolvedValue(undefined);
    fetchMock = jest.fn();
    (global as unknown as { fetch: jest.Mock }).fetch = fetchMock;
  });

  describe('sign', () => {
    it('produces a real HMAC-SHA256 of the raw body with the given secret (verifiable independently)', () => {
      const expected = createHmac('sha256', 'my-secret')
        .update('{"a":1}')
        .digest('hex');
      expect(service.sign('my-secret', '{"a":1}')).toBe(expected);
    });

    it('produces a different signature for a different secret over the same body', () => {
      const sigA = service.sign('secret-a', '{"a":1}');
      const sigB = service.sign('secret-b', '{"a":1}');
      expect(sigA).not.toBe(sigB);
    });
  });

  describe('deliver', () => {
    it('never contacts the URL when it fails the SSRF check', async () => {
      mockAssertPublicWebhookUrl.mockRejectedValue(
        new Error('URL resolves to a private IP'),
      );

      const result = await service.deliver(
        'http://169.254.169.254/',
        'secret',
        { hello: 'world' },
      );

      expect(result).toEqual({
        ok: false,
        error: 'URL resolves to a private IP',
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('signs the exact JSON body sent, in the sha256=<hex> header shape', async () => {
      fetchMock.mockResolvedValue({ ok: true, status: 200 });
      const payload = { event: 'sms.received', code: '123456' };

      await service.deliver('https://example.com/hook', 'my-secret', payload);

      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://example.com/hook');
      expect(init.method).toBe('POST');
      const expectedSig = createHmac('sha256', 'my-secret')
        .update(JSON.stringify(payload))
        .digest('hex');
      expect(init.headers['X-DiceSMS-Signature']).toBe(`sha256=${expectedSig}`);
      expect(init.body).toBe(JSON.stringify(payload));
    });

    it('reports success with the status code on a 2xx response', async () => {
      fetchMock.mockResolvedValue({ ok: true, status: 204 });
      await expect(
        service.deliver('https://example.com/hook', 'secret', {}),
      ).resolves.toEqual({
        ok: true,
        status: 204,
      });
    });

    it('reports failure (not a throw) on a non-2xx response', async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 500 });
      await expect(
        service.deliver('https://example.com/hook', 'secret', {}),
      ).resolves.toEqual({
        ok: false,
        status: 500,
        error: 'Non-2xx response: 500',
      });
    });

    it('reports failure (not a throw) when fetch itself rejects (network error)', async () => {
      fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));
      const result = await service.deliver(
        'https://example.com/hook',
        'secret',
        {},
      );
      expect(result.ok).toBe(false);
      expect(result.error).toContain('ECONNREFUSED');
    });

    it('reports a clear "Request timed out" message on an aborted (timed-out) request', async () => {
      const abortError = new Error('The operation was aborted');
      abortError.name = 'AbortError';
      fetchMock.mockRejectedValue(abortError);

      await expect(
        service.deliver('https://example.com/hook', 'secret', {}),
      ).resolves.toEqual({
        ok: false,
        error: 'Request timed out',
      });
    });
  });
});
