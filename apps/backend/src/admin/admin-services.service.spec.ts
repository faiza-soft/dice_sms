import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { AdminServicesService } from './admin-services.service';

/**
 * Covers TESTING_STRATEGY.md §3 priority #4: pricing/provider-mapping
 * changes are admin-trusted but still need correctness tests. Focuses on
 * create()'s provider-resolution branch (the bug this file's own docstring
 * describes fixing — mismapping a service to the wrong provider) and
 * delete()'s rental-history guard (a real FK-backed data-safety rule, not
 * just a UI nicety).
 */
describe('AdminServicesService', () => {
  let prisma: any;
  let audit: any;
  let service: AdminServicesService;

  beforeEach(() => {
    prisma = {
      service: {
        findUnique: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        groupBy: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      providerAccount: { findUnique: jest.fn(), findFirst: jest.fn() },
      rental: { count: jest.fn().mockResolvedValue(0) },
      providerServiceMap: { deleteMany: jest.fn() },
      $transaction: jest.fn((arg: unknown[]) => Promise.all(arg)),
    };
    audit = { log: jest.fn() };
    service = new AdminServicesService(prisma, audit);
  });

  describe('create', () => {
    it('rejects a duplicate service code before ever looking up a provider', async () => {
      prisma.service.findUnique.mockResolvedValue({ id: 'existing' });
      await expect(
        service.create('admin-1', {
          name: 'X',
          code: 'craigslist',
          basePriceCents: 10,
          providerServiceCode: 'x',
          providerCostCents: 5,
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.providerAccount.findUnique).not.toHaveBeenCalled();
      expect(prisma.providerAccount.findFirst).not.toHaveBeenCalled();
    });

    it('maps to the explicitly-picked providerAccountId when one is given, not the newest active provider', async () => {
      prisma.service.findUnique.mockResolvedValue(null);
      prisma.providerAccount.findUnique.mockResolvedValue({
        id: 'provider-picked',
      });
      prisma.service.create.mockResolvedValue({
        id: 'svc-1',
        code: 'craigslist',
      });

      await service.create('admin-1', {
        name: 'Craigslist',
        code: 'craigslist',
        basePriceCents: 10,
        providerServiceCode: 'cl',
        providerCostCents: 5,
        providerAccountId: 'provider-picked',
      });

      expect(prisma.providerAccount.findUnique).toHaveBeenCalledWith({
        where: { id: 'provider-picked' },
      });
      expect(prisma.providerAccount.findFirst).not.toHaveBeenCalled();
      expect(prisma.service.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            providerMappings: {
              create: expect.objectContaining({
                providerAccountId: 'provider-picked',
              }),
            },
          }),
        }),
      );
    });

    it('falls back to the newest active provider when providerAccountId is omitted (manual-entry path)', async () => {
      prisma.service.findUnique.mockResolvedValue(null);
      prisma.providerAccount.findFirst.mockResolvedValue({
        id: 'provider-newest',
      });
      prisma.service.create.mockResolvedValue({
        id: 'svc-1',
        code: 'craigslist',
      });

      await service.create('admin-1', {
        name: 'Craigslist',
        code: 'craigslist',
        basePriceCents: 10,
        providerServiceCode: 'cl',
        providerCostCents: 5,
      });

      expect(prisma.providerAccount.findFirst).toHaveBeenCalledWith({
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
      });
      expect(prisma.service.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            providerMappings: {
              create: expect.objectContaining({
                providerAccountId: 'provider-newest',
              }),
            },
          }),
        }),
      );
    });

    it('throws a distinct message for "no such provider" vs "no active provider at all"', async () => {
      prisma.service.findUnique.mockResolvedValue(null);
      prisma.providerAccount.findUnique.mockResolvedValue(null);

      await expect(
        service.create('admin-1', {
          name: 'X',
          code: 'x',
          basePriceCents: 10,
          providerServiceCode: 'x',
          providerCostCents: 5,
          providerAccountId: 'nonexistent',
        }),
      ).rejects.toThrow('Selected provider not found');

      prisma.providerAccount.findFirst.mockResolvedValue(null);
      await expect(
        service.create('admin-1', {
          name: 'X',
          code: 'x',
          basePriceCents: 10,
          providerServiceCode: 'x',
          providerCostCents: 5,
        }),
      ).rejects.toThrow('No active provider account configured');
    });

    it('audit-logs the new service', async () => {
      prisma.service.findUnique.mockResolvedValue(null);
      prisma.providerAccount.findFirst.mockResolvedValue({ id: 'provider-1' });
      prisma.service.create.mockResolvedValue({
        id: 'svc-1',
        code: 'craigslist',
      });

      await service.create('admin-1', {
        name: 'Craigslist',
        code: 'craigslist',
        basePriceCents: 10,
        providerServiceCode: 'cl',
        providerCostCents: 5,
      });

      expect(audit.log).toHaveBeenCalledWith(
        'admin-1',
        'service.create',
        'svc-1',
        { code: 'craigslist' },
      );
    });
  });

  describe('update', () => {
    it('allows re-saving a service under its own unchanged code (excludes self from the conflict check)', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        code: 'craigslist',
      });
      prisma.service.update.mockResolvedValue({
        id: 'svc-1',
        code: 'craigslist',
        basePriceCents: 20,
      });

      await expect(
        service.update('admin-1', 'svc-1', {
          code: 'craigslist',
          basePriceCents: 20,
        }),
      ).resolves.toBeDefined();
    });

    it('rejects renaming to a code another service already owns', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'other-svc',
        code: 'taken',
      });
      await expect(
        service.update('admin-1', 'svc-1', { code: 'taken' }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.service.update).not.toHaveBeenCalled();
    });
  });

  describe('delete', () => {
    it('throws NotFoundException for an unknown service', async () => {
      prisma.service.findUnique.mockResolvedValue(null);
      await expect(service.delete('admin-1', 'ghost')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('blocks deletion (singular message) when exactly one rental references the service', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        code: 'craigslist',
        name: 'Craigslist',
      });
      prisma.rental.count.mockResolvedValue(1);

      await expect(service.delete('admin-1', 'svc-1')).rejects.toThrow(
        "Can't delete — 1 rental reference this service. Disable it instead to stop new rentals.",
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('blocks deletion (plural message) when multiple rentals reference the service', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        code: 'craigslist',
        name: 'Craigslist',
      });
      prisma.rental.count.mockResolvedValue(3);

      await expect(service.delete('admin-1', 'svc-1')).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.delete('admin-1', 'svc-1')).rejects.toThrow(
        /3 rentals reference/,
      );
    });

    it('deletes the service and its provider mappings, then audit-logs, when nothing references it', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        code: 'craigslist',
        name: 'Craigslist',
      });
      prisma.rental.count.mockResolvedValue(0);

      await service.delete('admin-1', 'svc-1');

      expect(prisma.providerServiceMap.deleteMany).toHaveBeenCalledWith({
        where: { serviceId: 'svc-1' },
      });
      expect(prisma.service.delete).toHaveBeenCalledWith({
        where: { id: 'svc-1' },
      });
      expect(audit.log).toHaveBeenCalledWith(
        'admin-1',
        'service.delete',
        'svc-1',
        {
          code: 'craigslist',
          name: 'Craigslist',
        },
      );
    });
  });
});
