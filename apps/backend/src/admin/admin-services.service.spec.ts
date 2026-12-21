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
        // Only read by the same-active-name guard — defaults to "no
        // conflict found" so every pre-existing test (written before that
        // guard existed) keeps passing without its own mock.
        findFirst: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        groupBy: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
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

  describe('findAll', () => {
    it('filters by providerAccountId via a providerMappings relation filter, not text search', async () => {
      await service.findAll({ providerAccountId: 'acc-tellabot' });

      expect(prisma.service.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            providerMappings: { some: { providerAccountId: 'acc-tellabot' } },
          },
        }),
      );
      expect(prisma.service.count).toHaveBeenCalledWith({
        where: {
          providerMappings: { some: { providerAccountId: 'acc-tellabot' } },
        },
      });
    });

    it('combines a text search with a provider filter', async () => {
      await service.findAll({
        search: 'facebook',
        providerAccountId: 'acc-tellabot',
      });

      expect(prisma.service.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            OR: [
              { name: { contains: 'facebook', mode: 'insensitive' } },
              { code: { contains: 'facebook', mode: 'insensitive' } },
            ],
            providerMappings: { some: { providerAccountId: 'acc-tellabot' } },
          },
        }),
      );
    });

    it('omits the provider filter entirely when none is given', async () => {
      await service.findAll({});

      expect(prisma.service.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });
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

    it('rejects adding a second active service under the same name (case-insensitive), without ever looking up a provider', async () => {
      prisma.service.findUnique.mockResolvedValue(null);
      prisma.service.findFirst.mockResolvedValue({ code: 'facebook' });

      await expect(
        service.create('admin-1', {
          name: 'FACEBOOK',
          code: 'facebook-0013',
          basePriceCents: 19,
          providerServiceCode: '0013',
          providerCostCents: 9,
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.service.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            isActive: true,
            name: { equals: 'FACEBOOK', mode: 'insensitive' },
          },
        }),
      );
      expect(prisma.providerAccount.findUnique).not.toHaveBeenCalled();
      expect(prisma.providerAccount.findFirst).not.toHaveBeenCalled();
      expect(prisma.service.create).not.toHaveBeenCalled();
    });

    it('allows a same-named service through once confirmDuplicateName is set', async () => {
      prisma.service.findUnique.mockResolvedValue(null);
      prisma.service.findFirst.mockResolvedValue({ code: 'facebook' });
      prisma.providerAccount.findFirst.mockResolvedValue({ id: 'provider-1' });
      prisma.service.create.mockResolvedValue({
        id: 'new-1',
        code: 'facebook-m-0999',
      });

      await service.create('admin-1', {
        name: 'Facebook',
        code: 'facebook-m-0999',
        basePriceCents: 19,
        providerServiceCode: '0999',
        providerCostCents: 9,
        confirmDuplicateName: true,
      });

      expect(prisma.service.create).toHaveBeenCalled();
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

  describe('findFamily', () => {
    it('rejects an unknown service id', async () => {
      prisma.service.findUnique.mockResolvedValue(null);

      await expect(service.findFamily('nope')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('returns [] for a service with no familyKey, without ever querying for siblings', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        familyKey: null,
      });

      const result = await service.findFamily('svc-1');

      expect(result).toEqual([]);
      expect(prisma.service.findMany).not.toHaveBeenCalled();
    });

    it('fetches every service sharing the same familyKey', async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        familyKey: 'facebook',
      });
      prisma.service.findMany.mockResolvedValue([
        {
          id: 'svc-1',
          code: 'facebook',
          name: 'Facebook',
          providerMappings: [],
        },
        {
          id: 'svc-2',
          code: 'facebook-m-0521',
          name: 'Facebook-M',
          providerMappings: [],
        },
      ]);

      const result = await service.findFamily('svc-1');

      expect(prisma.service.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { familyKey: 'facebook' } }),
      );
      expect(result).toHaveLength(2);
    });
  });

  describe('findAllFamilies', () => {
    it('returns [] without querying members when no family exists', async () => {
      prisma.service.groupBy.mockResolvedValue([]);

      const result = await service.findAllFamilies();

      expect(result).toEqual([]);
      expect(prisma.service.findMany).not.toHaveBeenCalled();
    });

    it('groups members under their shared familyKey, naming the primary by code match', async () => {
      prisma.service.groupBy.mockResolvedValue([
        { familyKey: 'facebook', _count: { _all: 3 } },
      ]);
      prisma.service.findMany.mockResolvedValue([
        {
          id: 'svc-1',
          code: 'facebook',
          name: 'Facebook',
          basePriceCents: 19,
          isActive: true,
          familyKey: 'facebook',
        },
        {
          id: 'svc-2',
          code: 'facebook-m',
          name: 'Facebook-M',
          basePriceCents: 19,
          isActive: true,
          familyKey: 'facebook',
        },
      ]);

      const result = await service.findAllFamilies();

      expect(result).toEqual([
        {
          familyKey: 'facebook',
          primaryName: 'Facebook',
          members: [
            {
              id: 'svc-1',
              code: 'facebook',
              name: 'Facebook',
              basePriceCents: 19,
              isActive: true,
              familyKey: 'facebook',
            },
            {
              id: 'svc-2',
              code: 'facebook-m',
              name: 'Facebook-M',
              basePriceCents: 19,
              isActive: true,
              familyKey: 'facebook',
            },
          ],
        },
      ]);
    });
  });

  describe('groupIntoFamily', () => {
    it('rejects when primaryServiceId is not one of serviceIds', async () => {
      await expect(
        service.groupIntoFamily('admin-1', {
          serviceIds: ['svc-1', 'svc-2'],
          primaryServiceId: 'svc-9',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.service.updateMany).not.toHaveBeenCalled();
    });

    it('rejects an unknown primary service', async () => {
      prisma.service.findUnique.mockResolvedValue(null);

      await expect(
        service.groupIntoFamily('admin-1', {
          serviceIds: ['svc-1', 'svc-2'],
          primaryServiceId: 'svc-1',
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it("sets every given service's familyKey to the primary's own code, and audit-logs it", async () => {
      prisma.service.findUnique.mockResolvedValue({
        id: 'svc-1',
        code: 'facebook',
      });
      prisma.service.updateMany.mockResolvedValue({ count: 2 });

      const result = await service.groupIntoFamily('admin-1', {
        serviceIds: ['svc-1', 'svc-2'],
        primaryServiceId: 'svc-1',
      });

      expect(prisma.service.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['svc-1', 'svc-2'] } },
        data: { familyKey: 'facebook' },
      });
      expect(audit.log).toHaveBeenCalledWith(
        'admin-1',
        'service.group',
        'facebook',
        {
          serviceIds: ['svc-1', 'svc-2'],
          familyKey: 'facebook',
        },
      );
      expect(result).toEqual({ familyKey: 'facebook', updated: 2 });
    });
  });

  describe('autoGroupDuplicateActiveNames', () => {
    it('groups an ungrouped same-name duplicate, picking the shortest code as primary', async () => {
      prisma.service.findMany.mockResolvedValue([
        { id: 's1', code: 'amazon-0004', name: 'Amazon', familyKey: null },
        { id: 's2', code: 'amazon', name: 'Amazon', familyKey: null },
        { id: 's3', code: 'amazon-0024', name: 'Amazon', familyKey: null },
      ]);
      prisma.service.updateMany.mockResolvedValue({ count: 3 });

      const result = await service.autoGroupDuplicateActiveNames('admin-1');

      expect(prisma.service.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['s1', 's2', 's3'] } },
        data: { familyKey: 'amazon' },
      });
      expect(audit.log).toHaveBeenCalledWith(
        'admin-1',
        'service.autoGroup',
        'bulk',
        {
          groupsCreated: 1,
          servicesGrouped: 3,
        },
      );
      expect(result).toEqual({
        checked: 3,
        groupsCreated: 1,
        servicesGrouped: 3,
        dryRun: false,
      });
    });

    it('skips a group already fully grouped under one shared familyKey', async () => {
      prisma.service.findMany.mockResolvedValue([
        { id: 's1', code: 'facebook', name: 'Facebook', familyKey: 'facebook' },
        {
          id: 's2',
          code: 'facebook-m',
          name: 'Facebook',
          familyKey: 'facebook',
        },
      ]);

      const result = await service.autoGroupDuplicateActiveNames('admin-1');

      expect(prisma.service.updateMany).not.toHaveBeenCalled();
      expect(result).toEqual({
        checked: 2,
        groupsCreated: 0,
        servicesGrouped: 0,
        dryRun: false,
      });
    });

    it('re-groups a partially/inconsistently grouped duplicate under one consistent primary', async () => {
      prisma.service.findMany.mockResolvedValue([
        { id: 's1', code: 'aws', name: 'AWS', familyKey: null },
        {
          id: 's2',
          code: 'aws-0209',
          name: 'AWS',
          familyKey: 'something-stale',
        },
      ]);
      prisma.service.updateMany.mockResolvedValue({ count: 2 });

      const result = await service.autoGroupDuplicateActiveNames('admin-1');

      expect(prisma.service.updateMany).toHaveBeenCalledWith({
        where: { id: { in: ['s1', 's2'] } },
        data: { familyKey: 'aws' },
      });
      expect(result.groupsCreated).toBe(1);
    });

    it('dryRun reports the same counts and a sample, without writing or auditing anything', async () => {
      prisma.service.findMany.mockResolvedValue([
        { id: 's1', code: 'amazon-0004', name: 'Amazon', familyKey: null },
        { id: 's2', code: 'amazon', name: 'Amazon', familyKey: null },
      ]);

      const result = await service.autoGroupDuplicateActiveNames(
        'admin-1',
        true,
      );

      expect(prisma.service.updateMany).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
      expect(result).toEqual({
        checked: 2,
        groupsCreated: 1,
        servicesGrouped: 2,
        dryRun: true,
        sample: [
          { familyKey: 'amazon', memberCodes: ['amazon', 'amazon-0004'] },
        ],
      });
    });

    it('ignores a name with only one active service', async () => {
      prisma.service.findMany.mockResolvedValue([
        { id: 's1', code: 'wa', name: 'WhatsApp', familyKey: null },
      ]);

      const result = await service.autoGroupDuplicateActiveNames('admin-1');

      expect(prisma.service.updateMany).not.toHaveBeenCalled();
      expect(result).toEqual({
        checked: 1,
        groupsCreated: 0,
        servicesGrouped: 0,
        dryRun: false,
      });
    });
  });
});
