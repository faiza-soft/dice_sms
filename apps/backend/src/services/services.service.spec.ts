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

    it('returns [] for a disabled service without ever calling the provider router', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        isActive: false,
      });

      const result = await service.getCountryOptions('wa');

      expect(result).toEqual([]);
      expect(providerRouter.getAvailable).not.toHaveBeenCalled();
    });

    it('batches the provider-service-map lookup into one findMany instead of one findUnique per candidate', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        isActive: true,
      });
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
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        isActive: true,
      });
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

  /**
   * Area-code rent flow's "no state selected" branch (RentNumberModal) —
   * one row per active, non-hidden provider mapping across the service's
   * *entire family* (every Service.familyKey sibling, or just itself when
   * it isn't in one), each a plain price with no service/provider name —
   * see this method's own doc comment for why. The customer picks a
   * specific row (CreateRentalDto.serviceCode + providerAccountId)
   * instead of the single cheapest-derived price.
   */
  describe('getFamilyPriceOptions', () => {
    let prisma: any;
    let providerRouter: any;
    let service: ServicesService;

    beforeEach(() => {
      prisma = {
        service: { findUnique: jest.fn(), findMany: jest.fn() },
        providerServiceMap: { findMany: jest.fn() },
        // Only read for the per-row successRatePercent — defaults to "no
        // rental history anywhere" so every pre-existing test here (written
        // before that field existed) keeps resolving to successRatePercent: null.
        rental: { groupBy: jest.fn().mockResolvedValue([]) },
      };
      providerRouter = { getAvailable: jest.fn() };
      service = new ServicesService(prisma, providerRouter);
    });

    it('returns [] for an unknown service code without ever calling the provider router', async () => {
      prisma.service.findUnique.mockResolvedValue(null);

      const result = await service.getFamilyPriceOptions('nope');

      expect(result).toEqual([]);
      expect(providerRouter.getAvailable).not.toHaveBeenCalled();
    });

    it('returns [] for a disabled service without ever calling the provider router', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        code: 'wa',
        familyKey: null,
        isActive: false,
      });

      const result = await service.getFamilyPriceOptions('wa');

      expect(result).toEqual([]);
      expect(providerRouter.getAvailable).not.toHaveBeenCalled();
    });

    it('returns [] when no provider is active, without querying provider-service maps', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        code: 'wa',
        familyKey: null,
        isActive: true,
      });
      providerRouter.getAvailable.mockResolvedValue([]);

      const result = await service.getFamilyPriceOptions('wa');

      expect(result).toEqual([]);
      expect(prisma.providerServiceMap.findMany).not.toHaveBeenCalled();
    });

    it('treats a standalone (no familyKey) service as a family of one, pricing each mapping cheapest-first and flagging area-code support', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        code: 'wa',
        familyKey: null,
        isActive: true,
      });
      providerRouter.getAvailable.mockResolvedValue([
        {
          adapter: { supportsAreaCode: true },
          account: { id: 'acc-tellabot' },
        },
        { adapter: {}, account: { id: 'acc-durian' } },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValue([
        {
          serviceId: 'svc-1',
          providerAccountId: 'acc-tellabot',
          providerCostCents: 18,
          stockCount: 50,
        },
        {
          serviceId: 'svc-1',
          providerAccountId: 'acc-durian',
          providerCostCents: 4,
          stockCount: null,
        },
      ]);

      const result = await service.getFamilyPriceOptions('wa');

      expect(prisma.service.findMany).not.toHaveBeenCalled();
      expect(prisma.providerServiceMap.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            serviceId: { in: ['svc-1'] },
            hiddenFromCustomers: false,
          }),
        }),
      );
      expect(result).toEqual([
        {
          serviceCode: 'wa',
          providerAccountId: 'acc-durian',
          priceCents: 14,
          stockCount: null,
          supportsAreaCode: false,
          successRatePercent: null,
        },
        {
          serviceCode: 'wa',
          providerAccountId: 'acc-tellabot',
          priceCents: 28,
          stockCount: 50,
          supportsAreaCode: true,
          successRatePercent: null,
        },
      ]);
    });

    it("combines every family member's own mappings into one flat, cheapest-first list", async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-facebook',
        code: 'facebook',
        familyKey: 'facebook',
        isActive: true,
      });
      prisma.service.findMany.mockResolvedValue([
        { id: 'svc-facebook', code: 'facebook' },
        { id: 'svc-facebook-m', code: 'facebook-m-0521' },
      ]);
      providerRouter.getAvailable.mockResolvedValue([
        { adapter: {}, account: { id: 'acc-durian' } },
        {
          adapter: { supportsAreaCode: true },
          account: { id: 'acc-tellabot' },
        },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValue([
        {
          serviceId: 'svc-facebook',
          providerAccountId: 'acc-durian',
          providerCostCents: 9,
          stockCount: null,
        },
        {
          serviceId: 'svc-facebook',
          providerAccountId: 'acc-tellabot',
          providerCostCents: 35,
          stockCount: 10,
        },
        // Same provider, same price as the first row — offered only once.
        {
          serviceId: 'svc-facebook-m',
          providerAccountId: 'acc-durian',
          providerCostCents: 9,
          stockCount: null,
        },
      ]);

      const result = await service.getFamilyPriceOptions('facebook');

      expect(prisma.service.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { familyKey: 'facebook', isActive: true },
        }),
      );
      expect(result).toEqual([
        {
          serviceCode: 'facebook',
          providerAccountId: 'acc-durian',
          priceCents: 19,
          stockCount: null,
          supportsAreaCode: false,
          successRatePercent: null,
        },
        {
          serviceCode: 'facebook',
          providerAccountId: 'acc-tellabot',
          priceCents: 45,
          stockCount: 10,
          supportsAreaCode: true,
          successRatePercent: null,
        },
      ]);
    });

    it("computes each row's own successRatePercent from real rentals for that exact (service, provider) pair", async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        code: 'wa',
        familyKey: null,
        isActive: true,
      });
      providerRouter.getAvailable.mockResolvedValue([
        { adapter: {}, account: { id: 'acc-durian' } },
        { adapter: {}, account: { id: 'acc-tellabot' } },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValue([
        {
          serviceId: 'svc-1',
          providerAccountId: 'acc-durian',
          providerCostCents: 4,
          stockCount: null,
        },
        {
          serviceId: 'svc-1',
          providerAccountId: 'acc-tellabot',
          providerCostCents: 18,
          stockCount: null,
        },
      ]);
      prisma.rental.groupBy.mockImplementation(
        ({ where }: { where: { status?: unknown } }) =>
          Promise.resolve(
            where.status
              ? [
                  {
                    serviceId: 'svc-1',
                    providerAccountId: 'acc-durian',
                    _count: { _all: 3 },
                  },
                ] // only Durian has any successes
              : [
                  {
                    serviceId: 'svc-1',
                    providerAccountId: 'acc-durian',
                    _count: { _all: 4 },
                  },
                  {
                    serviceId: 'svc-1',
                    providerAccountId: 'acc-tellabot',
                    _count: { _all: 5 },
                  }, // rented, but zero successes
                ],
          ),
      );

      const result = await service.getFamilyPriceOptions('wa');

      expect(result).toEqual([
        {
          serviceCode: 'wa',
          providerAccountId: 'acc-durian',
          priceCents: 14,
          stockCount: null,
          supportsAreaCode: false,
          successRatePercent: 75,
        },
        {
          serviceCode: 'wa',
          providerAccountId: 'acc-tellabot',
          priceCents: 28,
          stockCount: null,
          supportsAreaCode: false,
          successRatePercent: 0,
        },
      ]);
    });

    it('skips a candidate with no provider-service mapping instead of crashing on an undefined lookup', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        code: 'wa',
        familyKey: null,
        isActive: true,
      });
      providerRouter.getAvailable.mockResolvedValue([
        { adapter: {}, account: { id: 'acc-unmapped' } },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValue([]);

      const result = await service.getFamilyPriceOptions('wa');

      expect(result).toEqual([]);
    });
  });

  /**
   * Service.familyKey grouping (collapseFamilies, private — exercised
   * through findAllActive since it does no pagination, unlike findBrowse,
   * keeping these assertions about the grouping itself rather than also
   * having to account for page-boundary effects).
   */
  describe('findAllActive — family grouping', () => {
    let prisma: any;
    let providerRouter: any;
    let service: ServicesService;

    beforeEach(() => {
      prisma = {
        service: { findMany: jest.fn() },
        siteSetting: {
          upsert: jest
            .fn()
            .mockResolvedValue({ id: 'singleton', defaultRentMinutes: 15 }),
        },
        // Only read by attachRealOptionCounts' own real-price-option-count
        // pass — defaults to "no active provider" so every test here keeps
        // its original member-count fallback unless it mocks otherwise.
        providerServiceMap: { findMany: jest.fn().mockResolvedValue([]) },
      };
      providerRouter = { getAvailable: jest.fn().mockResolvedValue([]) };
      service = new ServicesService(prisma, providerRouter);
    });

    it('collapses a family down to its primary (code === familyKey), attaching every member as variants sorted cheapest-first', async () => {
      prisma.service.findMany.mockResolvedValue([
        {
          code: 'facebook-0544',
          name: 'Facebook新',
          category: 'Social',
          basePriceCents: 31,
          ltrDailyPriceCents: null,
          multipleSms: false,
          iconUrl: null,
          displayOrder: null,
          familyKey: 'facebook',
        },
        {
          code: 'facebook',
          name: 'Facebook',
          category: 'Social',
          basePriceCents: 19,
          ltrDailyPriceCents: null,
          multipleSms: false,
          iconUrl: null,
          displayOrder: null,
          familyKey: 'facebook',
        },
        {
          code: 'facebook-m-0521',
          name: 'Facebook-M',
          category: 'Social',
          basePriceCents: 19,
          ltrDailyPriceCents: null,
          multipleSms: false,
          iconUrl: null,
          displayOrder: null,
          familyKey: 'facebook',
        },
      ]);

      const result = await service.findAllActive();

      expect(result).toHaveLength(1);
      expect(result[0]).toMatchObject({ code: 'facebook', name: 'Facebook' });
      expect(result[0].variants).toEqual([
        { code: 'facebook', name: 'Facebook', priceCents: 19 },
        { code: 'facebook-m-0521', name: 'Facebook-M', priceCents: 19 },
        { code: 'facebook-0544', name: 'Facebook新', priceCents: 31 },
      ]);
    });

    it('leaves a standalone service (no familyKey) with no variants field', async () => {
      prisma.service.findMany.mockResolvedValue([
        {
          code: 'wa',
          name: 'WhatsApp',
          category: 'Messaging',
          basePriceCents: 25,
          ltrDailyPriceCents: null,
          multipleSms: false,
          iconUrl: null,
          displayOrder: null,
          familyKey: null,
        },
      ]);

      const result = await service.findAllActive();

      expect(result).toHaveLength(1);
      expect(result[0].variants).toBeUndefined();
    });

    it("falls back to the cheapest member when the group's designated primary isn't in the result set", async () => {
      prisma.service.findMany.mockResolvedValue([
        {
          code: 'winzo-gold',
          name: 'Winzo gold',
          category: 'Gaming',
          basePriceCents: 25,
          ltrDailyPriceCents: null,
          multipleSms: false,
          iconUrl: null,
          displayOrder: null,
          familyKey: 'winzo',
        },
        {
          code: 'winzo-2',
          name: 'Winzo 2',
          category: 'Gaming',
          basePriceCents: 19,
          ltrDailyPriceCents: null,
          multipleSms: false,
          iconUrl: null,
          displayOrder: null,
          familyKey: 'winzo',
        },
        // Note: no row with code === 'winzo' here — e.g. deactivated separately.
      ]);

      const result = await service.findAllActive();

      expect(result).toHaveLength(1);
      expect(result[0].code).toBe('winzo-2');
    });

    it('reports priceOptionCount higher than the member count when a member carries more than one active provider', async () => {
      prisma.service.findMany.mockResolvedValue([
        {
          id: 'svc-facebook',
          code: 'facebook',
          name: 'Facebook',
          category: 'Social',
          basePriceCents: 19,
          ltrDailyPriceCents: null,
          multipleSms: false,
          iconUrl: null,
          displayOrder: null,
          familyKey: 'facebook',
        },
        {
          id: 'svc-facebook-m',
          code: 'facebook-m',
          name: 'Facebook-M',
          category: 'Social',
          basePriceCents: 19,
          ltrDailyPriceCents: null,
          multipleSms: false,
          iconUrl: null,
          displayOrder: null,
          familyKey: 'facebook',
        },
      ]);
      providerRouter.getAvailable.mockResolvedValue([
        { adapter: {}, account: { id: 'acc-durian' } },
        { adapter: {}, account: { id: 'acc-tellabot' } },
      ]);
      // Facebook itself carries two active providers; Facebook-M only one —
      // 3 real price options total, one more than the 2 family members.
      prisma.providerServiceMap.findMany.mockResolvedValue([
        {
          serviceId: 'svc-facebook',
          providerAccountId: 'acc-durian',
          providerCostCents: 9,
        },
        {
          serviceId: 'svc-facebook',
          providerAccountId: 'acc-tellabot',
          providerCostCents: 35,
        },
        {
          serviceId: 'svc-facebook-m',
          providerAccountId: 'acc-durian',
          providerCostCents: 21,
        },
      ]);

      const result = await service.findAllActive();

      expect(result).toHaveLength(1);
      expect(result[0].variants).toHaveLength(2);
      expect(result[0].priceOptionCount).toBe(3);
    });
  });
});
