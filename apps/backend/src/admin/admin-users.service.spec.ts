import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminUsersService } from './admin-users.service';

/**
 * Covers TESTING_STRATEGY.md §3 priority #4: balance adjustments are
 * admin-trusted but still real money — an off-by-one here is a real loss,
 * not just a display bug. Focuses on adjust() (the money-moving method)
 * and findAll()'s status-tab counting; exportCsv() is a thin wrapper over
 * the same query shape and gets one shape-check test.
 */
describe('AdminUsersService', () => {
  let prisma: any;
  let audit: any;
  let service: AdminUsersService;

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
        groupBy: jest.fn().mockResolvedValue([]),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      transaction: { create: jest.fn() },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    audit = { log: jest.fn() };
    service = new AdminUsersService(prisma, audit);
  });

  describe('adjust', () => {
    it('throws NotFoundException for an unknown user, before touching $transaction', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(
        service.adjust('admin-1', 'ghost-user', {
          balanceAdjustmentCents: 100,
        }),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('credits the balance and ledgers an ADMIN_ADJUSTMENT transaction for a positive adjustment', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        balanceCents: 1500,
        rentalLimit: 20,
        isBanned: false,
        transfersEnabled: false,
        createdAt: new Date(),
      });

      await service.adjust('admin-1', 'user-1', {
        balanceAdjustmentCents: 500,
      });

      // A credit isn't a debit, so no balance floor is added to the where.
      expect(prisma.user.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1' },
          data: expect.objectContaining({ balanceCents: { increment: 500 } }),
        }),
      );
      expect(prisma.transaction.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          type: 'ADMIN_ADJUSTMENT',
          amountCents: 500,
          balanceAfterCents: 1500, // the re-fetched post-update balance, not a re-derived value
          meta: { adminId: 'admin-1' },
        },
      });
    });

    it('debits the balance for a negative adjustment (a real decrement, not just a smaller credit), claiming it against a balance floor', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        balanceCents: 800,
        rentalLimit: 20,
        isBanned: false,
        transfersEnabled: false,
        createdAt: new Date(),
      });

      await service.adjust('admin-1', 'user-1', {
        balanceAdjustmentCents: -200,
      });

      expect(prisma.user.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1', balanceCents: { gte: 200 } },
          data: expect.objectContaining({ balanceCents: { increment: -200 } }),
        }),
      );
      expect(prisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ amountCents: -200 }),
        }),
      );
    });

    it('throws BadRequestException instead of driving the balance negative, and never ledgers or audit-logs', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });
      prisma.user.updateMany.mockResolvedValue({ count: 0 }); // balance was less than the requested debit

      await expect(
        service.adjust('admin-1', 'user-1', { balanceAdjustmentCents: -5000 }),
      ).rejects.toThrow(BadRequestException);

      expect(prisma.transaction.create).not.toHaveBeenCalled();
      expect(audit.log).not.toHaveBeenCalled();
    });

    it('does not ledger a transaction when balanceAdjustmentCents is omitted (isBanned/rentalLimit-only edit)', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        balanceCents: 1000,
        rentalLimit: 5,
        isBanned: true,
        transfersEnabled: false,
        createdAt: new Date(),
      });

      await service.adjust('admin-1', 'user-1', {
        isBanned: true,
        rentalLimit: 5,
      });

      expect(prisma.user.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-1' },
          data: { isBanned: true, rentalLimit: 5 },
        }),
      );
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it("does not ledger a transaction when balanceAdjustmentCents is exactly 0 (falsy, matches the source's truthiness check)", async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        balanceCents: 1000,
        rentalLimit: 20,
        isBanned: false,
        transfersEnabled: false,
        createdAt: new Date(),
      });

      await service.adjust('admin-1', 'user-1', { balanceAdjustmentCents: 0 });

      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it('audit-logs every adjustment with the admin id and the DTO', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'user-1' });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        email: 'a@example.com',
        balanceCents: 1000,
        rentalLimit: 20,
        isBanned: false,
        transfersEnabled: false,
        createdAt: new Date(),
      });

      await service.adjust('admin-1', 'user-1', {
        balanceAdjustmentCents: 500,
      });

      expect(audit.log).toHaveBeenCalledWith(
        'admin-1',
        'user.adjust',
        'user-1',
        {
          balanceAdjustmentCents: 500,
        },
      );
    });
  });

  describe('findAll (status tab counts)', () => {
    it('computes active/banned counts from the ungrouped-by-status baseWhere, independent of the active tab filter', async () => {
      prisma.user.groupBy.mockResolvedValue([
        { isBanned: false, _count: { _all: 7 } },
        { isBanned: true, _count: { _all: 2 } },
      ]);

      const result = await service.findAll({ status: 'banned' });

      expect(result.statusCounts).toEqual({ all: 9, active: 7, banned: 2 });
      // The count query itself still respects the active tab filter, even
      // though groupBy's baseWhere (used for the tab counts) doesn't.
      expect(prisma.user.count).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ isBanned: true }),
        }),
      );
    });

    it('trims stray whitespace from a search term rather than matching nothing', async () => {
      await service.findAll({ search: '  alice  ' });
      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            email: { contains: 'alice', mode: 'insensitive' },
          }),
        }),
      );
    });
  });

  describe('exportCsv', () => {
    it('produces a CSV header plus one row per user, with deletedAt reduced to a boolean', async () => {
      prisma.user.findMany.mockResolvedValue([
        {
          id: 'user-1',
          email: 'a@example.com',
          balanceCents: 100,
          rentalLimit: 20,
          isBanned: false,
          deletedAt: null,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
        },
      ]);

      const csv = await service.exportCsv({});
      const lines = csv.trim().split(/\r?\n/); // toCsv joins rows with \r\n (RFC 4180)
      expect(lines[0]).toBe(
        'id,email,balanceCents,rentalLimit,isBanned,deleted,createdAt',
      );
      expect(lines[1]).toContain('a@example.com');
      expect(lines[1]).toContain('false'); // deleted: false, derived from deletedAt === null
    });
  });
});
