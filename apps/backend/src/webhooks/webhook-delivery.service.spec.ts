import { createHmac } from 'crypto';
import { WebhookDeliveryService } from './webhook-delivery.service';
import { resolvePinnedWebhookTarget } from './ssrf-guard';

jest.mock('./ssrf-guard');

const closeMock = jest.fn().mockResolvedValue(undefined);
jest.mock('undici', () => ({
  Agent: jest.fn().mockImplementation(() => ({ close: closeMock })),
  fetch: jest.fn(),
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const undici = require('undici');

/**
 * deliver() already wraps every failure mode (SSRF-blocked, network error,
 * timeout, non-2xx) in its own try/catch and returns a clean {ok, error}
 * shape rather than throwing — this suite mainly confirms that's actually
 * true for each case, plus the HMAC signature shape webhook consumers rely
 * on to verify a delivery is genuine. `resolvePinnedWebhookTarget`'s
 * resolved IP is what deliver() now pins the outbound connection to (see
 * ssrf-guard.ts's M-5 fix) — undici's Agent/fetch are mocked since the real
 * ones would attempt a real DNS lookup + connection.
 */
describe('WebhookDeliveryService', () => {
  let service: WebhookDeliveryService;
  let fetchMock: jest.Mock;
  const mockResolvePinnedWebhookTarget =
    resolvePinnedWebhookTarget as jest.Mock;

  beforeEach(() => {
    service = new WebhookDeliveryService();
    mockResolvePinnedWebhookTarget.mockReset().mockResolvedValue({
      hostname: 'example.com',
      ip: '93.184.216.34',
      family: 4,
    });
    fetchMock = undici.fetch as jest.Mock;
    fetchMock.mockReset();
    closeMock.mockClear();
    (undici.Agent as jest.Mock).mockClear();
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
      mockResolvePinnedWebhookTarget.mockRejectedValue(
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

    it('passes redirect: "manual" so undici never auto-follows a redirect', async () => {
      fetchMock.mockResolvedValue({ ok: true, status: 200 });
      await service.deliver('https://example.com/hook', 'secret', {});
      expect(fetchMock).toHaveBeenCalledWith(
        'https://example.com/hook',
        expect.objectContaining({ redirect: 'manual' }),
      );
    });

    it('reports failure (not a throw, and never re-contacts a new target) on a redirect response — the SSRF guard pins only the original URL', async () => {
      // A receiver redirecting to e.g. http://169.254.169.254/ (cloud
      // metadata) relies on fetch auto-following it with no re-validation —
      // this is the actual attack this test guards against.
      fetchMock.mockResolvedValue({ ok: false, status: 302 });
      await expect(
        service.deliver('https://example.com/hook', 'secret', {}),
      ).resolves.toEqual({
        ok: false,
        status: 302,
        error: 'Redirect responses are not followed (SSRF protection).',
      });
      expect(fetchMock).toHaveBeenCalledTimes(1);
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

    it('pins the connection to the resolved IP via the Agent lookup hook, and closes it afterwards (M-5)', async () => {
      mockResolvePinnedWebhookTarget.mockResolvedValue({
        hostname: 'example.com',
        ip: '203.0.113.7',
        family: 4,
      });
      fetchMock.mockResolvedValue({ ok: true, status: 200 });

      await service.deliver('https://example.com/hook', 'secret', {});

      // The Agent is constructed with a lookup hook — never a real DNS
      // query — that always resolves to the exact IP resolvePinnedWebhookTarget
      // validated, closing the gap a second, independent lookup by fetch
      // itself would otherwise leave open for DNS rebinding. Both callback
      // shapes net.connect actually uses are covered: the plain
      // `(err, address, family)` form, and the `{ all: true }` array form
      // Node's Happy Eyeballs connect path uses (confirmed live — the
      // single-address form alone throws ERR_INVALID_IP_ADDRESS there).
      const agentOptions = (undici.Agent as jest.Mock).mock.calls[0][0];
      const plainCallback = jest.fn();
      agentOptions.connect.lookup('example.com', {}, plainCallback);
      expect(plainCallback).toHaveBeenCalledWith(null, '203.0.113.7', 4);

      const allCallback = jest.fn();
      agentOptions.connect.lookup('example.com', { all: true }, allCallback);
      expect(allCallback).toHaveBeenCalledWith(null, [
        { address: '203.0.113.7', family: 4 },
      ]);

      const [, init] = fetchMock.mock.calls[0];
      expect(init.dispatcher).toBe(
        (undici.Agent as jest.Mock).mock.results[0].value,
      );
      expect(closeMock).toHaveBeenCalled();
    });

    it('closes the pinned Agent even when the request fails', async () => {
      fetchMock.mockRejectedValue(new Error('ECONNREFUSED'));

      await service.deliver('https://example.com/hook', 'secret', {});

      expect(closeMock).toHaveBeenCalled();
    });
  });
});
