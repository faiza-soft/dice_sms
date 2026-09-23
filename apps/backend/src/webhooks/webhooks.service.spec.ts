import { WebhooksService } from './webhooks.service';
import { encryptSecret } from '../common/crypto/secret-cipher';

/**
 * ADR-007 regression coverage — the actual bug: migration 20260912121745
 * renamed secretHash -> signingSecretEncrypted without re-encrypting
 * existing rows (see that migration's own comment). decryptSecret() throws
 * on anything that isn't the iv.tag.ciphertext shape, so every pre-migration
 * webhook crashed delivery (and the /webhooks/me/test endpoint) on every
 * attempt. findMineForDelivery() now falls back to the raw stored value when
 * it doesn't look like ciphertext.
 */
describe('WebhooksService', () => {
  let prisma: any;
  let config: any;
  let service: WebhooksService;

  const KEY = 'a'.repeat(32);

  beforeEach(() => {
    prisma = { webhook: { findUnique: jest.fn() } };
    config = { get: jest.fn().mockReturnValue(KEY) };
    service = new WebhooksService(prisma, config);
  });

  describe('findMineForDelivery', () => {
    it('returns null when no active webhook exists', async () => {
      prisma.webhook.findUnique.mockResolvedValue(null);
      await expect(service.findMineForDelivery('user-1')).resolves.toBeNull();
    });

    it('decrypts a modern (post-migration) encrypted secret', async () => {
      const encrypted = encryptSecret('whsec_realsecret123', KEY);
      prisma.webhook.findUnique.mockResolvedValue({
        url: 'https://example.com/hook',
        signingSecretEncrypted: encrypted,
      });

      const result = await service.findMineForDelivery('user-1');

      expect(result).toEqual({
        url: 'https://example.com/hook',
        secret: 'whsec_realsecret123',
      });
    });

    it('falls back to the raw value instead of throwing for a legacy pre-migration row', async () => {
      // whsec_<hex> — generateSecret()'s real shape, never contains a '.'.
      const legacyRawSecret = 'whsec_deadbeefdeadbeefdeadbeefdeadbeef';
      prisma.webhook.findUnique.mockResolvedValue({
        url: 'https://example.com/hook',
        signingSecretEncrypted: legacyRawSecret,
      });

      const result = await service.findMineForDelivery('user-1');

      expect(result).toEqual({
        url: 'https://example.com/hook',
        secret: legacyRawSecret,
      });
    });
  });
});
