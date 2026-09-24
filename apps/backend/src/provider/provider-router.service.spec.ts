import { NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { ProviderRouterService } from './provider-router.service';
import type { DurianRcsAdapter } from './adapters/durianrcs.adapter';
import type { GetatextAdapter } from './adapters/getatext.adapter';
import type { MockProviderAdapter } from './adapters/mock.adapter';
import type { SmsManAdapter } from './adapters/sms-man.adapter';
import type { TellabotAdapter } from './adapters/tellabot.adapter';

/**
 * Covers getAvailable()'s failover ordering and its PROVIDER_MODE fallback
 * path, and getByProviderName()'s "never substitutes a different live
 * provider" contract — the class's own docstring calls this out as a
 * correctness requirement (a rental created via provider A must keep being
 * polled against provider A even if provider B becomes primary later), but
 * it had no test coverage before.
 */
describe('ProviderRouterService', () => {
  let config: jest.Mocked<ConfigService>;
  let prisma: any;
  const mockAdapter = { name: 'mock' } as MockProviderAdapter;
  const smsManAdapter = { name: 'sms-man' } as SmsManAdapter;
  const tellabotAdapter = { name: 'tellabot' } as TellabotAdapter;
  const getatextAdapter = { name: 'getatext' } as GetatextAdapter;
  const durianRcsAdapter = { name: 'durian-rcs' } as DurianRcsAdapter;

  function makeService(providerMode = 'mock') {
    config = {
      get: jest.fn().mockReturnValue(providerMode),
    } as unknown as jest.Mocked<ConfigService>;
    prisma = {
      providerAccount: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
    };
    return new ProviderRouterService(
      config,
      prisma,
      mockAdapter,
      smsManAdapter,
      tellabotAdapter,
      getatextAdapter,
      durianRcsAdapter,
    );
  }

  describe('getAvailable', () => {
    it('returns every active account paired with its adapter, newest-first as the DB query already orders them', async () => {
      const service = makeService();
      const accounts = [
        {
          id: 'a1',
          providerName: 'sms-man',
          createdAt: new Date('2026-02-01'),
        },
        {
          id: 'a2',
          providerName: 'tellabot',
          createdAt: new Date('2026-01-01'),
        },
      ];
      prisma.providerAccount.findMany.mockResolvedValue(accounts);

      const result = await service.getAvailable();

      expect(result).toEqual([
        { adapter: smsManAdapter, account: accounts[0] },
        { adapter: tellabotAdapter, account: accounts[1] },
      ]);
      expect(prisma.providerAccount.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isActive: true } }),
      );
    });

    it('drops any active account whose providerName does not match a known adapter, rather than throwing', async () => {
      const service = makeService();
      const accounts = [
        { id: 'a1', providerName: 'sms-man', createdAt: new Date() },
        {
          id: 'a2',
          providerName: 'some-retired-adapter',
          createdAt: new Date(),
        },
      ];
      prisma.providerAccount.findMany.mockResolvedValue(accounts);

      const result = await service.getAvailable();

      expect(result).toEqual([
        { adapter: smsManAdapter, account: accounts[0] },
      ]);
    });

    it('falls back to the PROVIDER_MODE adapter when no active account resolves to a known adapter', async () => {
      const service = makeService('live'); // adaptersByMode.live === smsManAdapter
      prisma.providerAccount.findMany.mockResolvedValue([]);
      const fallbackAccount = { id: 'fallback', providerName: 'sms-man' };
      prisma.providerAccount.findFirst.mockResolvedValue(fallbackAccount);

      const result = await service.getAvailable();

      expect(result).toEqual([
        { adapter: smsManAdapter, account: fallbackAccount },
      ]);
      expect(prisma.providerAccount.findFirst).toHaveBeenCalledWith({
        where: { providerName: 'sms-man' },
      });
    });

    it('defaults the fallback adapter to mock when PROVIDER_MODE is unset or unrecognized', async () => {
      const service = makeService('some-unknown-mode');
      prisma.providerAccount.findMany.mockResolvedValue([]);
      const fallbackAccount = { id: 'fallback', providerName: 'mock' };
      prisma.providerAccount.findFirst.mockResolvedValue(fallbackAccount);

      const result = await service.getAvailable();

      expect(result).toEqual([
        { adapter: mockAdapter, account: fallbackAccount },
      ]);
    });

    it('throws NotFoundException when even the fallback ProviderAccount row is missing (fresh/unseeded environment)', async () => {
      const service = makeService();
      prisma.providerAccount.findMany.mockResolvedValue([]);
      prisma.providerAccount.findFirst.mockResolvedValue(null);

      await expect(service.getAvailable()).rejects.toThrow(NotFoundException);
    });
  });

  describe('getByProviderName', () => {
    it('resolves the exact adapter for an already-fulfilled rental, ignoring which provider is currently primary', () => {
      const service = makeService('mock');

      expect(service.getByProviderName('sms-man')).toBe(smsManAdapter);
      expect(service.getByProviderName('tellabot')).toBe(tellabotAdapter);
    });

    it('throws NotFoundException for a providerName with no registered adapter', () => {
      const service = makeService();

      expect(() => service.getByProviderName('retired-provider')).toThrow(
        NotFoundException,
      );
    });
  });

  describe('getKnownProviderNames', () => {
    it('lists exactly the coded adapters, for the admin Add Provider flow', () => {
      const service = makeService();

      expect(service.getKnownProviderNames().sort()).toEqual(
        ['mock', 'sms-man', 'tellabot', 'getatext', 'durian-rcs'].sort(),
      );
    });
  });
});
