import { AdminAuditService } from './admin-audit.service';

/**
 * Covers ADR-005: log() previously let any failure (a transient DB error,
 * an oversized `meta`) propagate straight out as an uncaught exception —
 * since every one of its ~29 call sites awaits it right after their own
 * mutation already committed, that turned an already-successful admin
 * action into an apparent 500. log() must now swallow its own failures.
 * logDurable() is the separate, stronger guarantee used by money-critical
 * call sites (e.g. AdminPaymentsService.refundRental) — it writes an
 * outbox row inside the CALLER's own transaction instead.
 */
describe('AdminAuditService', () => {
  let prisma: any;
  let service: AdminAuditService;

  beforeEach(() => {
    prisma = {
      adminAuditLog: {
        create: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
    };
    service = new AdminAuditService(prisma);
  });

  describe('log', () => {
    it('writes the audit row on the happy path', async () => {
      prisma.adminAuditLog.create.mockResolvedValue({ id: 'log-1' });

      await service.log('admin-1', 'services.create', 'svc-1', { name: 'X' });

      expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
        data: {
          adminId: 'admin-1',
          action: 'services.create',
          target: 'svc-1',
          meta: { name: 'X' },
        },
      });
    });

    it("does NOT throw when the underlying insert fails — the caller's own (already-committed) mutation must never be reported as failed over this", async () => {
      prisma.adminAuditLog.create.mockRejectedValue(new Error('db blip'));

      await expect(
        service.log('admin-1', 'services.delete', 'svc-1'),
      ).resolves.toBeUndefined();
    });
  });

  describe('logDurable', () => {
    it('writes an admin.audit.log outbox event using the given transaction client, not a direct AdminAuditLog insert', async () => {
      const tx = { outboxEvent: { create: jest.fn().mockResolvedValue({}) } };

      await service.logDurable(
        tx as any,
        'admin-1',
        'payments.refundRental',
        'rental-1',
        { refundCents: 75 },
      );

      expect(tx.outboxEvent.create).toHaveBeenCalledWith({
        data: {
          routingKey: 'admin.audit.log',
          payload: {
            adminId: 'admin-1',
            action: 'payments.refundRental',
            target: 'rental-1',
            meta: { refundCents: 75 },
          },
        },
      });
      expect(prisma.adminAuditLog.create).not.toHaveBeenCalled();
    });

    it("propagates a failure to write the outbox row itself — this runs inside the caller's own transaction, so it should roll that transaction back rather than being swallowed", async () => {
      const tx = {
        outboxEvent: {
          create: jest.fn().mockRejectedValue(new Error('db blip')),
        },
      };

      await expect(
        service.logDurable(tx as any, 'admin-1', 'payments.refundRental'),
      ).rejects.toThrow('db blip');
    });
  });
});
