import { ProviderCostSyncService } from './provider-cost-sync.service';

describe('ProviderCostSyncService', () => {
  let prisma: {
    providerServiceMap: { findMany: jest.Mock; update: jest.Mock };
    service: { findUnique: jest.Mock; update: jest.Mock };
  };
  let router: { getAvailable: jest.Mock };
  let pricing: { syncSellPrice: jest.Mock; notifyAdmins: jest.Mock };
  let svc: ProviderCostSyncService;

  const account = { id: 'acc-1', providerName: 'getatext' };

  beforeEach(() => {
    prisma = {
      providerServiceMap: {
        findMany: jest.fn(),
        update: jest.fn().mockResolvedValue({}),
      },
      service: {
        findUnique: jest.fn().mockResolvedValue({
          id: 's1',
          name: 'WhatsApp',
          isActive: true,
          stockPaused: false,
        }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    router = { getAvailable: jest.fn() };
    pricing = {
      syncSellPrice: jest
        .fn()
        .mockResolvedValue({ changed: false, basePriceCents: 20 }),
      notifyAdmins: jest.fn().mockResolvedValue(undefined),
    };
    svc = new ProviderCostSyncService(
      prisma as never,
      router as never,
      pricing as never,
    );
  });

  function setup(mappings: unknown[], catalog: unknown[]) {
    prisma.providerServiceMap.findMany.mockResolvedValue(mappings);
    router.getAvailable.mockResolvedValue([
      {
        account,
        adapter: { getServiceCatalog: jest.fn().mockResolvedValue(catalog) },
      },
    ]);
  }

  it('updates changed costs and stock, then reprices the affected service', async () => {
    setup(
      [
        {
          id: 'm1',
          serviceId: 's1',
          providerServiceCode: 'wa',
          providerCostCents: 10,
          stockCount: 5,
        },
      ],
      [
        {
          providerServiceCode: 'wa',
          shortTermAvailable: 5,
          wholesaleCostCents: 12,
        },
      ],
    );

    const result = await svc.runOnce();

    expect(prisma.providerServiceMap.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { providerCostCents: 12 },
    });
    expect(pricing.syncSellPrice).toHaveBeenCalledWith('s1', { silent: true });
    expect(result.costsUpdated).toBe(1);
    expect(result.stockUpdated).toBe(0);
  });

  it('records a stock change even when the cost is unchanged', async () => {
    setup(
      [
        {
          id: 'm1',
          serviceId: 's1',
          providerServiceCode: 'wa',
          providerCostCents: 10,
          stockCount: 5,
        },
      ],
      [
        {
          providerServiceCode: 'wa',
          shortTermAvailable: 0,
          wholesaleCostCents: 10,
        },
      ],
    );

    const result = await svc.runOnce();

    expect(prisma.providerServiceMap.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { stockCount: 0 },
    });
    expect(result.stockUpdated).toBe(1);
    expect(result.costsUpdated).toBe(0);
  });

  it('pauses a service when no active provider has stock', async () => {
    prisma.providerServiceMap.findMany
      .mockResolvedValueOnce([
        {
          id: 'm1',
          serviceId: 's1',
          providerServiceCode: 'wa',
          providerCostCents: 10,
          stockCount: 5,
        },
      ])
      .mockResolvedValueOnce([{ stockCount: 0 }]);
    router.getAvailable.mockResolvedValue([
      {
        account,
        adapter: {
          getServiceCatalog: jest.fn().mockResolvedValue([
            {
              providerServiceCode: 'wa',
              shortTermAvailable: 0,
              wholesaleCostCents: 10,
            },
          ]),
        },
      },
    ]);

    const result = await svc.runOnce();

    expect(prisma.service.update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { isActive: false, stockPaused: true },
    });
    expect(pricing.notifyAdmins).toHaveBeenCalledWith(
      'SERVICE_STOCK_CHANGED',
      expect.anything(),
    );
    // Exactly one summary call, not one per paused service — the real
    // incident this regression-guards: applyStockRule's own per-service
    // notifyAdmins is now silenced by runOnce() (silent: true), and only
    // this one batch summary is sent.
    expect(pricing.notifyAdmins).toHaveBeenCalledTimes(1);
    expect(result.servicesPaused).toBe(1);
  });

  it('sends one summary notification instead of one per repriced service', async () => {
    setup(
      [
        {
          id: 'm1',
          serviceId: 's1',
          providerServiceCode: 'wa',
          providerCostCents: 10,
          stockCount: 5,
        },
        {
          id: 'm2',
          serviceId: 's2',
          providerServiceCode: 'tg',
          providerCostCents: 10,
          stockCount: 5,
        },
      ],
      [
        {
          providerServiceCode: 'wa',
          shortTermAvailable: 5,
          wholesaleCostCents: 12,
        },
        {
          providerServiceCode: 'tg',
          shortTermAvailable: 5,
          wholesaleCostCents: 15,
        },
      ],
    );
    pricing.syncSellPrice.mockResolvedValue({
      changed: true,
      basePriceCents: 99,
    });

    const result = await svc.runOnce();

    expect(pricing.notifyAdmins).toHaveBeenCalledTimes(1);
    expect(pricing.notifyAdmins).toHaveBeenCalledWith(
      'SERVICE_PRICE_CHANGED',
      expect.objectContaining({ title: 'Catalog sync: prices updated' }),
    );
    expect(result.servicesRepriced).toBe(2);
  });

  it('sends no notification when nothing actually changed', async () => {
    setup(
      [
        {
          id: 'm1',
          serviceId: 's1',
          providerServiceCode: 'wa',
          providerCostCents: 10,
          stockCount: 5,
        },
      ],
      [
        {
          providerServiceCode: 'wa',
          shortTermAvailable: 5,
          wholesaleCostCents: 10,
        },
      ],
    );

    await svc.runOnce();

    expect(pricing.notifyAdmins).not.toHaveBeenCalled();
  });

  it('resumes a paused service once stock returns', async () => {
    prisma.service.findUnique.mockResolvedValue({
      id: 's1',
      name: 'WhatsApp',
      isActive: false,
      stockPaused: true,
    });
    prisma.providerServiceMap.findMany
      .mockResolvedValueOnce([
        {
          id: 'm1',
          serviceId: 's1',
          providerServiceCode: 'wa',
          providerCostCents: 10,
          stockCount: 0,
        },
      ])
      .mockResolvedValueOnce([{ stockCount: 7 }]);
    router.getAvailable.mockResolvedValue([
      {
        account,
        adapter: {
          getServiceCatalog: jest.fn().mockResolvedValue([
            {
              providerServiceCode: 'wa',
              shortTermAvailable: 7,
              wholesaleCostCents: 10,
            },
          ]),
        },
      },
    ]);

    const result = await svc.runOnce();

    expect(prisma.service.update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { isActive: true, stockPaused: false },
    });
    expect(result.servicesResumed).toBe(1);
  });

  it('never re-enables a service an admin deactivated (stockPaused is false)', async () => {
    prisma.service.findUnique.mockResolvedValue({
      id: 's1',
      name: 'WhatsApp',
      isActive: false,
      stockPaused: false,
    });
    prisma.providerServiceMap.findMany
      .mockResolvedValueOnce([
        {
          id: 'm1',
          serviceId: 's1',
          providerServiceCode: 'wa',
          providerCostCents: 10,
          stockCount: 0,
        },
      ])
      .mockResolvedValueOnce([{ stockCount: 7 }]);
    router.getAvailable.mockResolvedValue([
      {
        account,
        adapter: {
          getServiceCatalog: jest.fn().mockResolvedValue([
            {
              providerServiceCode: 'wa',
              shortTermAvailable: 7,
              wholesaleCostCents: 10,
            },
          ]),
        },
      },
    ]);

    await svc.runOnce();

    expect(prisma.service.update).not.toHaveBeenCalled();
  });

  it('treats a provider with no stock figure (null) as available', async () => {
    prisma.providerServiceMap.findMany.mockResolvedValueOnce([
      { stockCount: null },
    ]);

    expect(await svc.applyStockRule('s1')).toBeNull();
    expect(prisma.service.update).not.toHaveBeenCalled();
  });

  it('pauses a service with zero active provider mappings, same as zero stock', async () => {
    prisma.providerServiceMap.findMany.mockResolvedValueOnce([]);

    const result = await svc.applyStockRule('s1');

    expect(prisma.service.update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { isActive: false, stockPaused: true },
    });
    expect(result).toBe('paused');
  });

  it('reevaluateServicesForProvider re-checks every service mapped to that provider', async () => {
    prisma.providerServiceMap.findMany
      // The lookup of every mapping for this provider account.
      .mockResolvedValueOnce([{ serviceId: 's1' }, { serviceId: 's2' }])
      // applyStockRule('s1')'s own active-mappings lookup — none left.
      .mockResolvedValueOnce([])
      // applyStockRule('s2')'s own active-mappings lookup — still has stock.
      .mockResolvedValueOnce([{ stockCount: 3 }]);
    prisma.service.findUnique
      .mockResolvedValueOnce({
        id: 's1',
        name: 'WhatsApp',
        isActive: true,
        stockPaused: false,
      })
      .mockResolvedValueOnce({
        id: 's2',
        name: 'Telegram',
        isActive: false,
        stockPaused: true,
      });

    const result = await svc.reevaluateServicesForProvider('acc-1');

    expect(prisma.providerServiceMap.findMany).toHaveBeenNthCalledWith(1, {
      where: { providerAccountId: 'acc-1' },
      select: { serviceId: true },
    });
    expect(result).toEqual({ paused: 1, resumed: 1 });
    // One summary covering both, not one notifyAdmins call per affected
    // service — a provider with hundreds of mapped services (Durian has
    // ~2850) would otherwise flood the admin notification list exactly
    // like the catalog-sync incident this whole batching fix addresses.
    expect(pricing.notifyAdmins).toHaveBeenCalledTimes(1);
    expect(pricing.notifyAdmins).toHaveBeenCalledWith(
      'SERVICE_STOCK_CHANGED',
      expect.objectContaining({ title: 'Provider status change' }),
    );
  });

  it('keeps processing the rest of a catalog when one entry fails to write', async () => {
    prisma.providerServiceMap.findMany.mockResolvedValue([
      {
        id: 'm1',
        serviceId: 's1',
        providerServiceCode: 'wa',
        providerCostCents: 10,
        stockCount: 5,
      },
      {
        id: 'm2',
        serviceId: 's2',
        providerServiceCode: 'tg',
        providerCostCents: 10,
        stockCount: 5,
      },
    ]);
    prisma.providerServiceMap.update
      .mockRejectedValueOnce(new Error('constraint violation'))
      .mockResolvedValue({});
    router.getAvailable.mockResolvedValue([
      {
        account,
        adapter: {
          getServiceCatalog: jest.fn().mockResolvedValue([
            {
              providerServiceCode: 'wa',
              shortTermAvailable: 5,
              wholesaleCostCents: 12,
            },
            {
              providerServiceCode: 'tg',
              shortTermAvailable: 5,
              wholesaleCostCents: 15,
            },
          ]),
        },
      },
    ]);

    const result = await svc.runOnce();

    expect(prisma.providerServiceMap.update).toHaveBeenCalledTimes(2);
    expect(pricing.syncSellPrice).toHaveBeenCalledWith('s2', { silent: true });
    expect(result.costsUpdated).toBe(1);
  });

  it('keeps processing other touched services when one fails to reprice', async () => {
    setup(
      [
        {
          id: 'm1',
          serviceId: 's1',
          providerServiceCode: 'wa',
          providerCostCents: 10,
          stockCount: 5,
        },
        {
          id: 'm2',
          serviceId: 's2',
          providerServiceCode: 'tg',
          providerCostCents: 10,
          stockCount: 5,
        },
      ],
      [
        {
          providerServiceCode: 'wa',
          shortTermAvailable: 5,
          wholesaleCostCents: 12,
        },
        {
          providerServiceCode: 'tg',
          shortTermAvailable: 5,
          wholesaleCostCents: 15,
        },
      ],
    );
    prisma.service.findUnique.mockResolvedValue({
      id: 's2',
      name: 'Telegram',
      isActive: true,
      stockPaused: false,
    });
    pricing.syncSellPrice
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce({ changed: true, basePriceCents: 25 });

    const result = await svc.runOnce();

    expect(pricing.syncSellPrice).toHaveBeenCalledTimes(2);
    expect(result.servicesRepriced).toBe(1);
  });

  it('reevaluateServicesForProvider keeps checking the rest when one service fails', async () => {
    prisma.providerServiceMap.findMany
      .mockResolvedValueOnce([{ serviceId: 's1' }, { serviceId: 's2' }])
      .mockRejectedValueOnce(new Error('db down')) // applyStockRule('s1')'s lookup
      .mockResolvedValueOnce([{ stockCount: 3 }]); // applyStockRule('s2')'s lookup
    prisma.service.findUnique.mockResolvedValue({
      id: 's2',
      name: 'Telegram',
      isActive: false,
      stockPaused: true,
    });

    const result = await svc.reevaluateServicesForProvider('acc-1');

    expect(result).toEqual({ paused: 0, resumed: 1 });
  });

  it('reevaluateServicesForProvider returns a zeroed result rather than throwing when the mapping lookup itself fails', async () => {
    prisma.providerServiceMap.findMany.mockRejectedValue(new Error('db down'));

    await expect(svc.reevaluateServicesForProvider('acc-1')).resolves.toEqual({
      paused: 0,
      resumed: 0,
    });
  });

  it('skips adapters that expose no catalog (Durian)', async () => {
    router.getAvailable.mockResolvedValue([
      { account, adapter: { getServiceCatalog: undefined } },
    ]);

    const result = await svc.runOnce();

    expect(prisma.providerServiceMap.update).not.toHaveBeenCalled();
    expect(result).toEqual({
      costsUpdated: 0,
      stockUpdated: 0,
      servicesRepriced: 0,
      servicesPaused: 0,
      servicesResumed: 0,
    });
  });

  it('keeps going when one provider catalog call fails', async () => {
    router.getAvailable.mockResolvedValue([
      {
        account,
        adapter: {
          getServiceCatalog: jest.fn().mockRejectedValue(new Error('down')),
        },
      },
    ]);

    const result = await svc.runOnce();

    expect(result.costsUpdated).toBe(0);
    expect(pricing.syncSellPrice).not.toHaveBeenCalled();
  });

  describe('runStockSync (Durian per-country stock)', () => {
    function stockSetup(getCountryList: jest.Mock, mappings: unknown[]) {
      router.getAvailable.mockResolvedValue([
        {
          account: { id: 'acc-d', providerName: 'durian-rcs', label: null },
          adapter: { getCountryList },
        },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValueOnce(mappings);
    }

    it('writes the US stock for each mapping and pauses a service that has none', async () => {
      const getCountryList = jest.fn().mockResolvedValue([]); // no US entry = zero stock
      stockSetup(getCountryList, [
        {
          id: 'm1',
          serviceId: 's1',
          providerServiceCode: '107',
          stockCount: 5,
        },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValueOnce([
        { stockCount: 0 },
      ]); // applyStockRule lookup
      prisma.service.findUnique.mockResolvedValue({
        id: 's1',
        name: 'WhatsApp',
        isActive: true,
        stockPaused: false,
      });

      const result = await svc.runStockSync();

      expect(prisma.providerServiceMap.update).toHaveBeenCalledWith({
        where: { id: 'm1' },
        data: { stockCount: 0 },
      });
      expect(prisma.service.update).toHaveBeenCalledWith({
        where: { id: 's1' },
        data: { isActive: false, stockPaused: true },
      });
      expect(result).toMatchObject({
        checked: 1,
        updated: 1,
        paused: 1,
        errors: 0,
      });
      expect(pricing.notifyAdmins).toHaveBeenCalledTimes(1);
      expect(pricing.notifyAdmins).toHaveBeenCalledWith(
        'SERVICE_STOCK_CHANGED',
        expect.objectContaining({ title: 'Stock sync' }),
      );
    });

    it('keeps the last known stock when a single lookup fails', async () => {
      const getCountryList = jest.fn().mockRejectedValue(new Error('timeout'));
      stockSetup(getCountryList, [
        {
          id: 'm1',
          serviceId: 's1',
          providerServiceCode: '107',
          stockCount: 9,
        },
      ]);

      const result = await svc.runStockSync();

      expect(prisma.providerServiceMap.update).not.toHaveBeenCalled();
      expect(prisma.service.update).not.toHaveBeenCalled();
      expect(result).toMatchObject({ checked: 0, updated: 0, errors: 1 });
    });

    it('skips providers that have no per-country stock call', async () => {
      router.getAvailable.mockResolvedValue([
        {
          account: { id: 'acc-t', providerName: 'tellabot', label: null },
          adapter: {},
        },
      ]);

      const result = await svc.runStockSync();

      expect(prisma.providerServiceMap.findMany).not.toHaveBeenCalled();
      expect(result).toMatchObject({ checked: 0, updated: 0, errors: 0 });
    });

    it('stockTick does nothing unless PROVIDER_STOCK_SYNC_ENABLED=true', async () => {
      const runSpy = jest.spyOn(svc, 'runStockSync');
      delete process.env.PROVIDER_STOCK_SYNC_ENABLED;

      await svc.stockTick();

      expect(runSpy).not.toHaveBeenCalled();
    });
  });

  it('does nothing on tick unless PROVIDER_COST_SYNC_ENABLED=true', async () => {
    const runSpy = jest.spyOn(svc, 'runOnce');
    delete process.env.PROVIDER_COST_SYNC_ENABLED;

    await svc.tick();

    expect(runSpy).not.toHaveBeenCalled();
  });
});
