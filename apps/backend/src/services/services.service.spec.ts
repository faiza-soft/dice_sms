import { ServicesService } from './services.service';

/**
 * ADR-007 regression coverage — the actual bug: getCountryOptions() ran one
 * providerServiceMap.findUnique() per candidate inside the loop, same N+1
 * shape already fixed in reserveNumber() (rentals.service.ts). No spec
 * existed for this service before.
 */
describe('ServicesService', () => {
  describe('getCountryOptions', () => {
    let prisma: any;
    let providerRouter: any;
    let service: ServicesService;

    beforeEach(() => {
      prisma = {
        service: { findUnique: jest.fn() },
        providerServiceMap: { findMany: jest.fn() },
      };
      providerRouter = { getAvailable: jest.fn() };
      service = new ServicesService(prisma, providerRouter);
    });

    it('returns [] for an unknown service code without ever calling the provider router', async () => {
      prisma.service.findUnique.mockResolvedValue(null);

      const result = await service.getCountryOptions('nope');

      expect(result).toEqual([]);
      expect(providerRouter.getAvailable).not.toHaveBeenCalled();
    });

    it('batches the provider-service-map lookup into one findMany instead of one findUnique per candidate', async () => {
      prisma.service.findUnique.mockResolvedValue({ id: 'svc-1' });
      const adapterA = {
        getCountryList: jest.fn().mockRejectedValue(new Error('down')),
      };
      const adapterB = {
        getCountryList: jest
          .fn()
          .mockResolvedValue([{ code: 'us', name: 'United States' }]),
      };
      providerRouter.getAvailable.mockResolvedValue([
        { adapter: adapterA, account: { id: 'acc-a' } },
        { adapter: adapterB, account: { id: 'acc-b' } },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValue([
        { providerAccountId: 'acc-a', providerServiceCode: 'code-a' },
        { providerAccountId: 'acc-b', providerServiceCode: 'code-b' },
      ]);

      const result = await service.getCountryOptions('wa');

      expect(prisma.providerServiceMap.findMany).toHaveBeenCalledTimes(1);
      expect(prisma.providerServiceMap.findMany).toHaveBeenCalledWith({
        where: {
          serviceId: 'svc-1',
          providerAccountId: { in: ['acc-a', 'acc-b'] },
        },
      });
      expect(result).toEqual([{ code: 'us', name: 'United States' }]);
    });

    it('skips a candidate with no provider-service mapping instead of crashing on an undefined lookup', async () => {
      prisma.service.findUnique.mockResolvedValue({ id: 'svc-1' });
      const adapter = { getCountryList: jest.fn() };
      providerRouter.getAvailable.mockResolvedValue([
        { adapter, account: { id: 'acc-unmapped' } },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValue([]); // no mapping for this service+account

      const result = await service.getCountryOptions('wa');

      expect(adapter.getCountryList).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });
  });
});
