import { NotFoundException } from '@nestjs/common';
import {
  ServicePricingService,
  SELL_MARGIN_CENTS,
} from './service-pricing.service';

describe('ServicePricingService', () => {
  let prisma: {
    service: { findUnique: jest.Mock; findMany: jest.Mock; update: jest.Mock };
    providerServiceMap: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
      update: jest.Mock;
    };
    user: { findMany: jest.Mock };
    notification: { createMany: jest.Mock };
  };
  let svc: ServicePricingService;

  beforeEach(() => {
    prisma = {
      service: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockResolvedValue({}),
      },
      providerServiceMap: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        update: jest.fn().mockResolvedValue({}),
      },
      user: { findMany: jest.fn().mockResolvedValue([{ id: 'admin-1' }]) },
      notification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    svc = new ServicePricingService(prisma as never);
  });

  it('sets sell price to the cheapest active cost plus the margin and notifies admins', async () => {
    prisma.service.findUnique.mockResolvedValue({
      id: 's1',
      name: 'WhatsApp',
      basePriceCents: 17,
    });
    prisma.providerServiceMap.findMany.mockResolvedValue([
      {
        providerCostCents: 20,
      },
    ]);

    const result = await svc.syncSellPrice('s1');

    expect(result).toEqual({
      changed: true,
      basePriceCents: 20 + SELL_MARGIN_CENTS,
    });
    expect(prisma.service.update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { basePriceCents: 30 },
    });
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          userId: 'admin-1',
          type: 'SERVICE_PRICE_CHANGED',
        }),
      ],
    });
  });

  it('{ silent: true } still updates the price but skips notifyAdmins — for a caller batching many services into its own one summary', async () => {
    prisma.service.findUnique.mockResolvedValue({
      id: 's1',
      name: 'WhatsApp',
      basePriceCents: 17,
    });
    prisma.providerServiceMap.findMany.mockResolvedValue([
      {
        providerCostCents: 20,
      },
    ]);

    const result = await svc.syncSellPrice('s1', { silent: true });

    expect(result).toEqual({ changed: true, basePriceCents: 30 });
    expect(prisma.service.update).toHaveBeenCalledWith({
      where: { id: 's1' },
      data: { basePriceCents: 30 },
    });
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
  });

  it('uses the admin custom price instead of cost + margin, and the lowest of several providers', async () => {
    prisma.service.findUnique.mockResolvedValue({
      id: 's1',
      name: 'WhatsApp',
      basePriceCents: 17,
    });
    prisma.providerServiceMap.findMany.mockResolvedValue([
      { providerCostCents: 20, customPriceCents: 75 },
      { providerCostCents: 50, customPriceCents: null },
    ]);

    const result = await svc.syncSellPrice('s1');

    expect(result).toEqual({ changed: true, basePriceCents: 60 });
  });

  it('does nothing when the price is already correct', async () => {
    prisma.service.findUnique.mockResolvedValue({
      id: 's1',
      name: 'WhatsApp',
      basePriceCents: 30,
    });
    prisma.providerServiceMap.findMany.mockResolvedValue([
      {
        providerCostCents: 20,
      },
    ]);

    const result = await svc.syncSellPrice('s1');

    expect(result).toEqual({ changed: false, basePriceCents: 30 });
    expect(prisma.service.update).not.toHaveBeenCalled();
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
  });

  it('leaves the price alone when no active provider carries the service', async () => {
    prisma.service.findUnique.mockResolvedValue({
      id: 's1',
      name: 'WhatsApp',
      basePriceCents: 17,
    });
    prisma.providerServiceMap.findMany.mockResolvedValue([]);

    const result = await svc.syncSellPrice('s1');

    expect(result).toEqual({ changed: false, basePriceCents: 17 });
    expect(prisma.service.update).not.toHaveBeenCalled();
  });

  it('setProviderCost updates the mapping and then re-derives the price', async () => {
    prisma.providerServiceMap.findUnique.mockResolvedValue({ id: 'm1' });
    prisma.service.findUnique.mockResolvedValue({
      id: 's1',
      name: 'WhatsApp',
      basePriceCents: 17,
    });
    prisma.providerServiceMap.findMany.mockResolvedValue([
      {
        providerCostCents: 12,
      },
    ]);

    const result = await svc.setProviderCost('s1', 'p1', 12);

    expect(prisma.providerServiceMap.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { providerCostCents: 12 },
    });
    expect(result).toEqual({ changed: true, basePriceCents: 22 });
  });

  it('setProviderCost also sets hiddenFromCustomers when given, leaving it untouched when omitted', async () => {
    prisma.providerServiceMap.findUnique.mockResolvedValue({ id: 'm1' });
    prisma.service.findUnique.mockResolvedValue({
      id: 's1',
      name: 'WhatsApp',
      basePriceCents: 17,
    });
    prisma.providerServiceMap.findMany.mockResolvedValue([
      {
        providerCostCents: 12,
      },
    ]);

    await svc.setProviderCost('s1', 'p1', 12, true);

    expect(prisma.providerServiceMap.update).toHaveBeenCalledWith({
      where: { id: 'm1' },
      data: { providerCostCents: 12, hiddenFromCustomers: true },
    });

    await svc.setProviderCost('s1', 'p1', 12);

    expect(prisma.providerServiceMap.update).toHaveBeenLastCalledWith({
      where: { id: 'm1' },
      data: { providerCostCents: 12 },
    });
  });

  it('setProviderCost rejects a provider that is not mapped to the service', async () => {
    prisma.providerServiceMap.findUnique.mockResolvedValue(null);

    await expect(svc.setProviderCost('s1', 'p9', 5)).rejects.toThrow(
      NotFoundException,
    );
    expect(prisma.providerServiceMap.update).not.toHaveBeenCalled();
  });

  it('notifyAdmins swallows a failure instead of throwing, since the price/stock/provider change it describes already stands', async () => {
    prisma.notification.createMany.mockRejectedValue(new Error('db down'));

    await expect(
      svc.notifyAdmins('SERVICE_PRICE_CHANGED', { title: 't', body: 'b' }),
    ).resolves.toBeUndefined();
  });

  it('syncSellPrice still reports the price change even if notifying admins fails', async () => {
    prisma.service.findUnique.mockResolvedValue({
      id: 's1',
      name: 'WhatsApp',
      basePriceCents: 17,
    });
    prisma.providerServiceMap.findMany.mockResolvedValue([
      {
        providerCostCents: 20,
      },
    ]);
    prisma.notification.createMany.mockRejectedValue(new Error('db down'));

    const result = await svc.syncSellPrice('s1');

    expect(result).toEqual({ changed: true, basePriceCents: 30 });
    expect(prisma.service.update).toHaveBeenCalled();
  });

  describe('resyncAllPrices', () => {
    it('corrects only the services whose stored price no longer matches their cheapest active provider cost', async () => {
      prisma.service.findMany.mockResolvedValue([
        { id: 's1', basePriceCents: 13 }, // stale — real margin should be 10, not 7
        { id: 's2', basePriceCents: 28 }, // already correct
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValue([
        { serviceId: 's1', providerCostCents: 6 },
        { serviceId: 's2', providerCostCents: 18 },
      ]);

      const result = await svc.resyncAllPrices();

      expect(prisma.service.update).toHaveBeenCalledTimes(1);
      expect(prisma.service.update).toHaveBeenCalledWith({
        where: { id: 's1' },
        data: { basePriceCents: 16 },
      });
      expect(result).toEqual({ checked: 2, changed: 1, dryRun: false });
    });

    it('leaves a service with no active provider mapping untouched', async () => {
      prisma.service.findMany.mockResolvedValue([
        { id: 's1', basePriceCents: 50 },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValue([]);

      const result = await svc.resyncAllPrices();

      expect(prisma.service.update).not.toHaveBeenCalled();
      expect(result).toEqual({ checked: 1, changed: 0, dryRun: false });
    });

    it('sends one summary notification instead of one per corrected service', async () => {
      prisma.service.findMany.mockResolvedValue([
        { id: 's1', basePriceCents: 13 },
        { id: 's2', basePriceCents: 99 },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValue([
        { serviceId: 's1', providerCostCents: 6 },
        { serviceId: 's2', providerCostCents: 6 },
      ]);

      await svc.resyncAllPrices();

      expect(prisma.notification.createMany).toHaveBeenCalledTimes(1);
      expect(prisma.notification.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: [expect.objectContaining({ title: 'Bulk price resync' })],
        }),
      );
    });

    it('sends no notification when nothing needed correcting', async () => {
      prisma.service.findMany.mockResolvedValue([
        { id: 's1', basePriceCents: 16 },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValue([
        { serviceId: 's1', providerCostCents: 6 },
      ]);

      await svc.resyncAllPrices();

      expect(prisma.notification.createMany).not.toHaveBeenCalled();
    });

    it('dryRun reports the same counts and a sample, without writing or notifying anything', async () => {
      prisma.service.findMany.mockResolvedValue([
        { id: 's1', code: 'alipay', name: 'Alipay', basePriceCents: 13 },
        { id: 's2', code: 'cleo', name: 'Cleo', basePriceCents: 25 },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValue([
        { serviceId: 's1', providerCostCents: 6 },
        { serviceId: 's2', providerCostCents: 18 },
      ]);

      const result = await svc.resyncAllPrices(true);

      expect(prisma.service.update).not.toHaveBeenCalled();
      expect(prisma.notification.createMany).not.toHaveBeenCalled();
      expect(result).toEqual({
        checked: 2,
        changed: 2,
        dryRun: true,
        sample: [
          { code: 'alipay', name: 'Alipay', oldCents: 13, newCents: 16 },
          { code: 'cleo', name: 'Cleo', oldCents: 25, newCents: 28 },
        ],
      });
    });
  });
});
