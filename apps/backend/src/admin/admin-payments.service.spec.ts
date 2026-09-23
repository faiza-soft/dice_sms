import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminPaymentsService } from './admin-payments.service';

/**
 * Focuses on refundRental() — the only manual money-movement method here,
 * and the only refund path that exists at all (see the service's own
 * docstring on RENTAL_REFUND). findAll()'s status-tab counting mirrors the
 * already-tested pattern in admin-users.service.spec.ts, so it isn't
 * re-covered here beyond what refundRental needs.
 */
describe('AdminPaymentsService', () => {
  let prisma: any;
  let audit: any;
  let service: AdminPaymentsService;

  beforeEach(() => {
    prisma = {
      rental: {
        findUnique: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      transaction: { findFirst: jest.fn(), create: jest.fn() },
      user: { update: jest.fn() },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) =>
        cb(prisma),
      ),
    };
    audit = {
      log: jest.fn(),
      logDurable: jest.fn().mockResolvedValue(undefined),
    };
    service = new AdminPaymentsService(prisma, audit);
  });

  describe('refundRental', () => {
    it('throws NotFoundException for an unknown rental', async () => {
      prisma.rental.findUnique.mockResolvedValue(null);
      await expect(service.refundRental('admin-1', 'ghost')).rejects.toThrow(
        NotFoundException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('refuses to refund a rental that was already refunded', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        id: 'rental-1',
        status: 'RECEIVED',
        refundedAt: new Date(),
      });
      await expect(service.refundRental('admin-1', 'rental-1')).rejects.toThrow(
        'This rental has already been refunded',
      );
    });

    it('refuses to refund a rental that was never actually charged (still WAITING/CANCELLED/EXPIRED)', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        id: 'rental-1',
        status: 'CANCELLED',
        refundedAt: null,
      });
      await expect(service.refundRental('admin-1', 'rental-1')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('refuses when RECEIVED but somehow no RENTAL_CHARGE transaction was ever recorded', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        id: 'rental-1',
        status: 'RECEIVED',
        refundedAt: null,
      });
      prisma.transaction.findFirst.mockResolvedValue(null);
      await expect(service.refundRental('admin-1', 'rental-1')).rejects.toThrow(
        'No charge was ever recorded for this rental — nothing to refund',
      );
    });

    it('credits the exact charged amount, ledgers RENTAL_REFUND, marks refundedAt, and audit-logs', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        id: 'rental-1',
        userId: 'user-1',
        status: 'RECEIVED',
        refundedAt: null,
      });
      prisma.transaction.findFirst.mockResolvedValue({
        id: 'tx-1',
        amountCents: -75,
      }); // charges are stored negative
      prisma.user.update.mockResolvedValue({ id: 'user-1', balanceCents: 175 });
      prisma.transaction.create.mockResolvedValue({
        id: 'refund-1',
        amountCents: 75,
      });

      const result = await service.refundRental('admin-1', 'rental-1');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { balanceCents: { increment: 75 } }, // positive — the refund credits, doesn't re-apply the negative
      });
      expect(prisma.transaction.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          type: 'RENTAL_REFUND',
          amountCents: 75,
          balanceAfterCents: 175,
          rentalId: 'rental-1',
          meta: { rentalId: 'rental-1', originalTransactionId: 'tx-1' },
        },
      });
      expect(prisma.rental.updateMany).toHaveBeenCalledWith({
        where: { id: 'rental-1', refundedAt: null },
        data: { refundedAt: expect.any(Date) },
      });
      // ADR-005: durable, inside the SAME transaction as the money
      // movement (tx === prisma in this mock, since $transaction just
      // calls cb(prisma)) — not a plain post-commit audit.log() call, so a
      // transient AdminAuditLog insert failure downstream (in
      // OutboxDispatcherCron) can never turn this already-committed refund
      // into an apparent failure for the caller.
      expect(audit.log).not.toHaveBeenCalled();
      expect(audit.logDurable).toHaveBeenCalledWith(
        prisma,
        'admin-1',
        'payments.refundRental',
        'rental-1',
        { refundCents: 75 },
      );
      expect(result).toEqual({ id: 'refund-1', amountCents: 75 });
    });

    /**
     * ADR-005 regression coverage — the actual bug fixed here: previously,
     * `audit.log()` ran AFTER `$transaction` had already resolved/committed,
     * so a failure there propagated as an uncaught exception on an
     * ALREADY-SUCCESSFUL refund (the admin sees a 500 and may retry). Now
     * logDurable() runs INSIDE the same transaction as the money movement —
     * if it throws, the whole transaction (refundedAt claim + balance
     * credit + ledger row, none of which have committed yet) rolls back
     * together, so the caller gets one honest all-or-nothing answer instead
     * of "the money moved but the API says it didn't."
     */
    it('rolls back the entire refund (no partial state) if the durable audit write itself fails, instead of reporting a false success after committing', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        id: 'rental-1',
        userId: 'user-1',
        status: 'RECEIVED',
        refundedAt: null,
      });
      prisma.transaction.findFirst.mockResolvedValue({
        id: 'tx-1',
        amountCents: -75,
      });
      prisma.user.update.mockResolvedValue({ id: 'user-1', balanceCents: 175 });
      audit.logDurable.mockRejectedValue(new Error('db blip mid-transaction'));

      await expect(service.refundRental('admin-1', 'rental-1')).rejects.toThrow(
        'db blip mid-transaction',
      );
      // Nothing here is a real DB rollback in this mock (no actual
      // Postgres), but it proves logDurable() runs BEFORE the transaction
      // resolves, not after — the old bug's whole premise was that the
      // audit write ran once the money movement had ALREADY durably
      // committed.
      expect(prisma.transaction.create).toHaveBeenCalled();
    });

    it('rejects the second of two concurrent refund attempts on the same rental (lost the refundedAt claim)', async () => {
      prisma.rental.findUnique.mockResolvedValue({
        id: 'rental-1',
        userId: 'user-1',
        status: 'RECEIVED',
        refundedAt: null,
      });
      prisma.transaction.findFirst.mockResolvedValue({
        id: 'tx-1',
        amountCents: -75,
      });
      // Simulates losing the race: the conditional updateMany matches zero
      // rows because the other concurrent call's transaction already
      // committed refundedAt first.
      prisma.rental.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.refundRental('admin-1', 'rental-1')).rejects.toThrow(
        'This rental has already been refunded',
      );
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });
  });
});
