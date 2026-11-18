import { NotFoundException } from '@nestjs/common';
import {
  ServicePricingService,
  SELL_MARGIN_CENTS,
} from './service-pricing.service';

describe('ServicePricingService', () => {
  let prisma: {
    service: { findUnique: jest.Mock; update: jest.Mock };
    providerServiceMap: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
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
        update: jest.fn().mockResolvedValue({}),
      },
      providerServiceMap: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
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
    prisma.providerServiceMap.findFirst.mockResolvedValue({
      providerCostCents: 20,
    });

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

  it('does nothing when the price is already correct', async () => {
    prisma.service.findUnique.mockResolvedValue({
      id: 's1',
      name: 'WhatsApp',
      basePriceCents: 30,
    });
    prisma.providerServiceMap.findFirst.mockResolvedValue({
      providerCostCents: 20,
    });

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
    prisma.providerServiceMap.findFirst.mockResolvedValue(null);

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
    prisma.providerServiceMap.findFirst.mockResolvedValue({
      providerCostCents: 12,
    });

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
    prisma.providerServiceMap.findFirst.mockResolvedValue({
      providerCostCents: 12,
    });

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
    prisma.providerServiceMap.findFirst.mockResolvedValue({
      providerCostCents: 20,
    });
    prisma.notification.createMany.mockRejectedValue(new Error('db down'));

    const result = await svc.syncSellPrice('s1');

    expect(result).toEqual({ changed: true, basePriceCents: 30 });
    expect(prisma.service.update).toHaveBeenCalled();
  });
});
