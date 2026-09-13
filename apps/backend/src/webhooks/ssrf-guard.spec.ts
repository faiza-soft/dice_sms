import { promises as dns } from 'dns';
import {
  assertPublicWebhookUrl,
  resolvePinnedWebhookTarget,
} from './ssrf-guard';

jest.mock('dns', () => ({
  promises: { lookup: jest.fn() },
}));

const mockLookup = dns.lookup as jest.Mock;

/**
 * assertPublicWebhookUrl (save-time) and resolvePinnedWebhookTarget
 * (send-time, M-5) share the same resolution+validation logic — this suite
 * covers both call sites over that shared behavior, plus the pinned-IP
 * result resolvePinnedWebhookTarget adds on top.
 */
describe('ssrf-guard', () => {
  beforeEach(() => {
    mockLookup.mockReset();
  });

  describe('resolvePinnedWebhookTarget', () => {
    it('returns the literal IP directly when the URL has no hostname to resolve', async () => {
      await expect(
        resolvePinnedWebhookTarget('http://93.184.216.34/hook'),
      ).resolves.toEqual({
        hostname: '93.184.216.34',
        ip: '93.184.216.34',
        family: 4,
      });
      expect(mockLookup).not.toHaveBeenCalled();
    });

    it('rejects a literal private/reserved IP', async () => {
      await expect(
        resolvePinnedWebhookTarget('http://127.0.0.1/hook'),
      ).rejects.toThrow('internal address');
    });

    it('rejects the cloud-metadata literal IP', async () => {
      await expect(
        resolvePinnedWebhookTarget('http://169.254.169.254/hook'),
      ).rejects.toThrow('internal address');
    });

    it("rejects one of this app's own internal Docker hostnames outright, without a DNS lookup", async () => {
      await expect(
        resolvePinnedWebhookTarget('http://backend:3000/hook'),
      ).rejects.toThrow('internal address');
      expect(mockLookup).not.toHaveBeenCalled();
    });

    it('resolves a public hostname and pins to its first resolved address', async () => {
      mockLookup.mockResolvedValue([
        { address: '203.0.113.7', family: 4 },
        { address: '203.0.113.8', family: 4 },
      ]);
      await expect(
        resolvePinnedWebhookTarget('https://example.com/hook'),
      ).resolves.toEqual({
        hostname: 'example.com',
        ip: '203.0.113.7',
        family: 4,
      });
    });

    it('rejects a hostname if ANY resolved address is private — even if others are public (rebinding-shaped answer)', async () => {
      mockLookup.mockResolvedValue([
        { address: '203.0.113.7', family: 4 },
        { address: '169.254.169.254', family: 4 },
      ]);
      await expect(
        resolvePinnedWebhookTarget('https://example.com/hook'),
      ).rejects.toThrow('internal address');
    });

    it('rejects when DNS resolution fails', async () => {
      mockLookup.mockRejectedValue(new Error('ENOTFOUND'));
      await expect(
        resolvePinnedWebhookTarget('https://no-such-host.invalid/hook'),
      ).rejects.toThrow("Could not resolve this URL's host.");
    });

    it('rejects an unparseable URL', async () => {
      await expect(resolvePinnedWebhookTarget('not-a-url')).rejects.toThrow(
        'Invalid URL',
      );
    });
  });

  describe('assertPublicWebhookUrl (save-time check, same underlying logic)', () => {
    it('resolves (does not throw) for a public hostname', async () => {
      mockLookup.mockResolvedValue([{ address: '203.0.113.7', family: 4 }]);
      await expect(
        assertPublicWebhookUrl('https://example.com/hook'),
      ).resolves.toBeUndefined();
    });

    it('throws for a private IPv6 address', async () => {
      // A bracketed IPv6 literal in a URL's hostname (`[::1]`) isn't
      // recognized by net.isIP()'s literal fast-path, so this actually
      // takes the DNS-lookup branch below — dns.lookup('[::1]', ...) still
      // resolves it to the real address, which isPrivateOrReservedIp then
      // correctly rejects.
      mockLookup.mockResolvedValue([{ address: '::1', family: 6 }]);
      await expect(assertPublicWebhookUrl('http://[::1]/hook')).rejects.toThrow(
        'internal address',
      );
    });
  });
});
