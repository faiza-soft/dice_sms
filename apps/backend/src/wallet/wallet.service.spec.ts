import { BadRequestException } from '@nestjs/common';
import { WalletService } from './wallet.service';
import {
  WalletError,
  WalletErrorCode,
  WalletNotFoundError,
} from './wallet-error';
import type { PaymentGateway } from './interfaces/payment-gateway.interface';

/**
 * Covers TESTING_STRATEGY.md §3 priority #1 (WalletService) — balance
 * arithmetic, transfer guard clauses, and deposit webhook idempotency are
 * the highest-risk business logic in the codebase (real money).
 */
describe('WalletService', () => {
  let prisma: any;
  let gateway: jest.Mocked<PaymentGateway>;
  let service: WalletService;

  beforeEach(() => {
    prisma = {
      user: {
        findUniqueOrThrow: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      transaction: {
        // Defaults to "no recent duplicate" — the dedicated duplicate-guard
        // tests override this per-call.
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
        aggregate: jest.fn().mockResolvedValue({ _sum: { amountCents: 0 } }),
        groupBy: jest.fn().mockResolvedValue([]),
      },
      pendingDeposit: {
        create: jest.fn(),
        findUnique: jest.fn(),
        // Defaults to "no recent duplicate" — the dedicated duplicate-guard
        // tests override this per-call.
        findFirst: jest.fn().mockResolvedValue(null),
        update: jest.fn(),
        // Defaults to "won the race" (count: 1) — the one test that cares
        // about losing it overrides this per-call.
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(
        async (callback: (tx: unknown) => Promise<unknown>) => callback(prisma),
      ),
    };
    gateway = {
      createPayment: jest.fn(),
      parseWebhook: jest.fn(),
    };
    service = new WalletService(prisma, gateway);
  });

  describe('getWallet', () => {
    it('returns the balance, the 20 most recent transactions, and real aggregate totals/counts', async () => {
      prisma.user.findUniqueOrThrow.mockResolvedValue({ balanceCents: 990 });
      prisma.transaction.findMany.mockResolvedValue([{ id: 'tx1' }]);
      prisma.transaction.aggregate
        .mockResolvedValueOnce({ _sum: { amountCents: 5000 } }) // DEPOSIT
        .mockResolvedValueOnce({ _sum: { amountCents: -3200 } }); // RENTAL_CHARGE (stored negative)
      prisma.transaction.groupBy.mockResolvedValue([
        { type: 'DEPOSIT', _count: { _all: 2 } },
        { type: 'RENTAL_CHARGE', _count: { _all: 3 } },
        { type: 'RENTAL_REFUND', _count: { _all: 1 } },
        { type: 'REFERRAL_COMMISSION', _count: { _all: 1 } },
      ]);

      const result = await service.getWallet('user-1');

      expect(result).toEqual({
        balanceCents: 990,
        transactions: [{ id: 'tx1' }],
        totalDepositedCents: 5000,
        totalSpentCents: 3200,
        transactionCounts: {
          all: 7,
          deposits: 2,
          rentals: 3,
          refunds: 1,
          referrals: 1,
        },
      });
      expect(prisma.transaction.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'user-1' }, take: 20 }),
      );
    });
  });

  describe('createDeposit', () => {
    it('creates the gateway payment and saves a matching PendingDeposit row', async () => {
      const payment = {
        gatewayPaymentId: 'gw-1',
        payUrl: 'https://pay.example/gw-1',
      };
      gateway.createPayment.mockResolvedValue(payment as never);
      prisma.pendingDeposit.create.mockResolvedValue({ id: 'pd-1' });

      const result = await service.createDeposit('user-1', 5000);

      expect(result).toBe(payment);
      expect(prisma.pendingDeposit.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          gatewayPaymentId: 'gw-1',
          amountCents: 5000,
        },
      });
    });

    it('rejects a second deposit for the same amount within a minute of an existing WAITING one, instead of creating a second payable invoice', async () => {
      // No idempotency key reaches the gateway (createPayment's own orderId
      // is freshly regenerated every call, so forwarding it wouldn't help
      // either) — this duplicate-submission guard is this app's own
      // defense against a network-blip retry creating two live invoices.
      prisma.pendingDeposit.findFirst.mockResolvedValue({
        id: 'pd-existing',
        status: 'WAITING',
      });

      await expect(service.createDeposit('user-1', 5000)).rejects.toThrow(
        'check your pending deposits',
      );
      expect(gateway.createPayment.mock.calls.length).toBe(0);
    });

    it('propagates the error (rather than reporting false success) when the gateway invoice was created and every retry of the local row save still fails', async () => {
      const payment = {
        gatewayPaymentId: 'gw-2',
        payUrl: 'https://pay.example/gw-2',
      };
      gateway.createPayment.mockResolvedValue(payment as never);
      const dbError = new Error('connection reset');
      prisma.pendingDeposit.create.mockRejectedValue(dbError);

      await expect(service.createDeposit('user-1', 5000)).rejects.toThrow(
        'connection reset',
      );
      expect(prisma.pendingDeposit.create).toHaveBeenCalledTimes(3);
    });

    it('recovers from a transient DB blip and still saves the row, instead of permanently orphaning the gateway invoice on the first failure', async () => {
      const payment = {
        gatewayPaymentId: 'gw-3',
        payUrl: 'https://pay.example/gw-3',
      };
      gateway.createPayment.mockResolvedValue(payment as never);
      prisma.pendingDeposit.create
        .mockRejectedValueOnce(new Error('connection reset'))
        .mockResolvedValueOnce({ id: 'pd-3' });

      const result = await service.createDeposit('user-1', 5000);

      expect(result).toBe(payment);
      expect(prisma.pendingDeposit.create).toHaveBeenCalledTimes(2);
    });
  });

  describe('transfer', () => {
    const fromUser = {
      id: 'user-1',
      email: 'sender@example.com',
      transfersEnabled: true,
      balanceCents: 1000,
    };

    it('blocks the transfer when transfersEnabled is false', async () => {
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...fromUser,
        transfersEnabled: false,
      });

      await expect(
        service.transfer('user-1', 'recipient@example.com', 100),
      ).rejects.toThrow(new WalletError(WalletErrorCode.TRANSFERS_DISABLED));
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('blocks sending to your own email (case-insensitive)', async () => {
      prisma.user.findUniqueOrThrow.mockResolvedValue(fromUser);

      await expect(
        service.transfer('user-1', 'SENDER@example.com', 100),
      ).rejects.toThrow(
        new WalletError(WalletErrorCode.CANNOT_TRANSFER_TO_SELF),
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a second transfer to the same recipient for the same amount within a minute, instead of debiting twice', async () => {
      // No idempotency key anywhere in this flow — a double-click or a
      // client retry on a slow connection used to pass this same
      // balance-check twice in a row.
      prisma.user.findUniqueOrThrow.mockResolvedValue(fromUser);
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-2',
        email: 'recipient@example.com',
      });
      prisma.transaction.findMany.mockResolvedValue([
        { meta: { toEmail: 'recipient@example.com' } },
      ]);

      await expect(
        service.transfer('user-1', 'recipient@example.com', 100),
      ).rejects.toThrow('check your transaction history');
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('blocks the transfer when the balance is insufficient', async () => {
      prisma.user.findUniqueOrThrow.mockResolvedValue(fromUser);
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-2',
        email: 'recipient@example.com',
      });
      // Conditional on the WHERE clause, not a separate read-then-write check
      // (see wallet.service.ts) — count: 0 is how "insufficient balance" is
      // discovered, from inside the transaction it races against.
      prisma.user.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.transfer('user-1', 'recipient@example.com', 5000),
      ).rejects.toThrow(new WalletError(WalletErrorCode.NOT_ENOUGH_BALANCE));
      expect(prisma.$transaction).toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('reports TRANSFERS_DISABLED, not NOT_ENOUGH_BALANCE, when transfersEnabled was flipped off after the pre-check but before the debit transaction ran', async () => {
      // The pre-check (outside the transaction) still sees transfersEnabled:
      // true; an admin disables it in the narrow window before the
      // transaction's own conditional debit runs, which now also guards on
      // transfersEnabled — losing that claim re-reads the user to report
      // the real reason, not just assume insufficient balance.
      prisma.user.findUniqueOrThrow
        .mockResolvedValueOnce(fromUser) // pre-check
        .mockResolvedValueOnce({ ...fromUser, transfersEnabled: false }); // re-read after the lost claim
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-2',
        email: 'recipient@example.com',
      });
      prisma.user.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.transfer('user-1', 'recipient@example.com', 100),
      ).rejects.toThrow(new WalletError(WalletErrorCode.TRANSFERS_DISABLED));
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('throws WalletNotFoundError when the recipient does not exist', async () => {
      prisma.user.findUniqueOrThrow.mockResolvedValue(fromUser);
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.transfer('user-1', 'ghost@example.com', 100),
      ).rejects.toThrow(
        new WalletNotFoundError(
          WalletErrorCode.RECIPIENT_NOT_FOUND,
          'Recipient not found',
        ),
      );
    });

    it('atomically debits the sender and credits the recipient on success', async () => {
      const toUser = { id: 'user-2', email: 'recipient@example.com' };
      prisma.user.findUniqueOrThrow
        .mockResolvedValueOnce(fromUser) // pre-transaction read (transfersEnabled/self-transfer checks)
        .mockResolvedValueOnce({ id: 'user-1', balanceCents: 900 }); // re-read inside tx, after the debit
      prisma.user.findUnique.mockResolvedValue(toUser);
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.update.mockResolvedValue({ id: 'user-2', balanceCents: 100 }); // recipient after increment

      const result = await service.transfer(
        'user-1',
        'recipient@example.com',
        100,
      );

      expect(result).toEqual({ success: true });
      // Conditional on the WHERE clause, not a separate read-then-write —
      // this is what closes the race against a concurrent transfer (see
      // wallet.service.ts).
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'user-1',
          balanceCents: { gte: 100 },
          transfersEnabled: true,
        },
        data: { balanceCents: { decrement: 100 } },
      });
      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-2' },
        data: { balanceCents: { increment: 100 } },
      });
      expect(prisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            type: 'TRANSFER_OUT',
            amountCents: -100,
          }),
        }),
      );
      expect(prisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-2',
            type: 'TRANSFER_IN',
            amountCents: 100,
          }),
        }),
      );
    });
  });

  describe('handleDepositWebhook', () => {
    it('rejects a webhook with an invalid signature before touching the database', async () => {
      gateway.parseWebhook.mockImplementation(() => {
        throw new BadRequestException('Invalid IPN signature');
      });

      await expect(
        service.handleDepositWebhook('{}', 'bad-sig'),
      ).rejects.toThrow('Invalid IPN signature');
      expect(prisma.pendingDeposit.findUnique).not.toHaveBeenCalled();
    });

    it('silently ignores a webhook for a payment id it has never seen', async () => {
      gateway.parseWebhook.mockReturnValue({
        gatewayPaymentId: 'unknown-payment',
        status: 'finished',
        priceAmountCents: 1000,
      });
      prisma.pendingDeposit.findUnique.mockResolvedValue(null);

      await service.handleDepositWebhook('{}', 'sig');

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('does not re-credit a deposit that is already FINISHED (idempotency)', async () => {
      gateway.parseWebhook.mockReturnValue({
        gatewayPaymentId: 'payment-1',
        status: 'finished',
        priceAmountCents: 1000,
      });
      prisma.pendingDeposit.findUnique.mockResolvedValue({
        id: 'dep-1',
        status: 'FINISHED',
        userId: 'user-1',
      });

      await service.handleDepositWebhook('{}', 'sig');

      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.user.update).not.toHaveBeenCalled();
    });

    it('only updates the pending status for a non-finished gateway status', async () => {
      gateway.parseWebhook.mockReturnValue({
        gatewayPaymentId: 'payment-1',
        status: 'confirming',
        priceAmountCents: 1000,
      });
      prisma.pendingDeposit.findUnique.mockResolvedValue({
        id: 'dep-1',
        status: 'WAITING',
        userId: 'user-1',
      });

      await service.handleDepositWebhook('{}', 'sig');

      expect(prisma.pendingDeposit.updateMany).toHaveBeenCalledWith({
        where: { id: 'dep-1', status: { not: 'FINISHED' } },
        data: { status: 'CONFIRMING' },
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    /**
     * ADR-008 regression coverage — the actual bug: this write used to be a
     * plain unconditional update(). A reordered/retried delivery of an
     * earlier non-finished webhook, processed AFTER a separate delivery had
     * already finished this deposit, would silently downgrade status back
     * from FINISHED — reopening the credit path for a genuine redelivery of
     * the original "finished" event (which gateways send routinely) and
     * double-crediting the balance.
     */
    it('does not downgrade an already-FINISHED deposit when a stale non-finished webhook is processed after the fact', async () => {
      gateway.parseWebhook.mockReturnValue({
        gatewayPaymentId: 'payment-1',
        status: 'confirming',
        priceAmountCents: 1000,
      });
      prisma.pendingDeposit.findUnique.mockResolvedValue({
        id: 'dep-1',
        status: 'WAITING', // stale read — another delivery finished it in the meantime
        userId: 'user-1',
      });
      prisma.pendingDeposit.updateMany.mockResolvedValue({ count: 0 });

      await service.handleDepositWebhook('{}', 'sig');

      expect(prisma.pendingDeposit.updateMany).toHaveBeenCalledWith({
        where: { id: 'dep-1', status: { not: 'FINISHED' } },
        data: { status: 'CONFIRMING' },
      });
      // The claim lost (count: 0) — must not fall through to crediting.
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('credits the balance, ledgers a DEPOSIT transaction, and marks the deposit FINISHED on success', async () => {
      gateway.parseWebhook.mockReturnValue({
        gatewayPaymentId: 'payment-1',
        status: 'finished',
        priceAmountCents: 1000,
      });
      prisma.pendingDeposit.findUnique.mockResolvedValue({
        id: 'dep-1',
        status: 'WAITING',
        userId: 'user-1',
        amountCents: 1000,
      });
      prisma.user.update.mockResolvedValue({
        id: 'user-1',
        balanceCents: 1990,
      });

      await service.handleDepositWebhook('{}', 'sig');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { balanceCents: { increment: 1000 } },
      });
      expect(prisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'user-1',
            type: 'DEPOSIT',
            amountCents: 1000,
            balanceAfterCents: 1990,
          }),
        }),
      );
      // The FINISHED write is the conditional updateMany itself (see the
      // service's comment on why) — there's no separate .update() call for
      // it on the success path.
      expect(prisma.pendingDeposit.updateMany).toHaveBeenCalledWith({
        where: { id: 'dep-1', status: { not: 'FINISHED' } },
        data: { status: 'FINISHED' },
      });
    });

    it('skips crediting the balance when a concurrent delivery already finished the deposit', async () => {
      gateway.parseWebhook.mockReturnValue({
        gatewayPaymentId: 'payment-1',
        status: 'finished',
        priceAmountCents: 1000,
      });
      prisma.pendingDeposit.findUnique.mockResolvedValue({
        id: 'dep-1',
        status: 'WAITING',
        userId: 'user-1',
        amountCents: 1000,
      });
      prisma.pendingDeposit.updateMany.mockResolvedValue({ count: 0 });

      await service.handleDepositWebhook('{}', 'sig');

      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it('credits the amount the invoice was created for, not the amount echoed in the webhook', async () => {
      // A leaked webhook secret / gateway bug claiming a huge figure must not
      // inflate the balance — the deposit was for $10, so $10 is credited.
      gateway.parseWebhook.mockReturnValue({
        gatewayPaymentId: 'payment-1',
        status: 'finished',
        priceAmountCents: 99_900,
      });
      prisma.pendingDeposit.findUnique.mockResolvedValue({
        id: 'dep-1',
        status: 'WAITING',
        userId: 'user-1',
        amountCents: 1000,
      });

      await service.handleDepositWebhook('{}', 'sig');

      // Way outside the tolerance band → deposit fails, nothing is credited.
      expect(prisma.pendingDeposit.updateMany).toHaveBeenCalledWith({
        where: { id: 'dep-1', status: { not: 'FINISHED' } },
        data: { status: 'FAILED' },
      });
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it('credits the invoice amount (not the webhook figure) and records the mismatch on a small discrepancy', async () => {
      gateway.parseWebhook.mockReturnValue({
        gatewayPaymentId: 'payment-1',
        status: 'finished',
        priceAmountCents: 1010,
      });
      prisma.pendingDeposit.findUnique.mockResolvedValue({
        id: 'dep-1',
        status: 'WAITING',
        userId: 'user-1',
        amountCents: 1000,
      });
      prisma.user.update.mockResolvedValue({
        id: 'user-1',
        balanceCents: 2000,
      });

      await service.handleDepositWebhook('{}', 'sig');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { balanceCents: { increment: 1000 } },
      });
      expect(prisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amountCents: 1000,
            meta: expect.objectContaining({ reportedAmountCents: 1010 }),
          }),
        }),
      );
    });

    it('credits netAmountCents (gateway fee deducted) instead of the full invoice amount when the gateway reports one', async () => {
      gateway.parseWebhook.mockReturnValue({
        gatewayPaymentId: 'payment-1',
        status: 'finished',
        priceAmountCents: 1000,
        netAmountCents: 950, // Plisio took a 50¢ commission
      });
      prisma.pendingDeposit.findUnique.mockResolvedValue({
        id: 'dep-1',
        status: 'WAITING',
        userId: 'user-1',
        amountCents: 1000,
      });
      prisma.user.update.mockResolvedValue({ id: 'user-1', balanceCents: 950 });

      await service.handleDepositWebhook('{}', 'sig');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { balanceCents: { increment: 950 } },
      });
      expect(prisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amountCents: 950,
            meta: expect.objectContaining({
              grossAmountCents: 1000,
              feeCents: 50,
            }),
          }),
        }),
      );
    });

    it('falls back to crediting the full invoice amount when netAmountCents is absent (non-Plisio gateway, or fee unknown)', async () => {
      gateway.parseWebhook.mockReturnValue({
        gatewayPaymentId: 'payment-1',
        status: 'finished',
        priceAmountCents: 1000,
        // netAmountCents omitted entirely — today's behavior for every gateway
        // before this feature existed, and for Plisio payments where the fee
        // wasn't reported.
      });
      prisma.pendingDeposit.findUnique.mockResolvedValue({
        id: 'dep-1',
        status: 'WAITING',
        userId: 'user-1',
        amountCents: 1000,
      });
      prisma.user.update.mockResolvedValue({
        id: 'user-1',
        balanceCents: 1000,
      });

      await service.handleDepositWebhook('{}', 'sig');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { balanceCents: { increment: 1000 } },
      });
      expect(prisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amountCents: 1000,
            meta: expect.not.objectContaining({
              grossAmountCents: expect.anything(),
            }),
          }),
        }),
      );
    });

    it('ignores a bogus netAmountCents that is not smaller than the invoice amount, and credits the full invoice amount instead', async () => {
      gateway.parseWebhook.mockReturnValue({
        gatewayPaymentId: 'payment-1',
        status: 'finished',
        priceAmountCents: 1000,
        netAmountCents: 1500, // larger than what was invoiced — never trusted to inflate the credit
      });
      prisma.pendingDeposit.findUnique.mockResolvedValue({
        id: 'dep-1',
        status: 'WAITING',
        userId: 'user-1',
        amountCents: 1000,
      });
      prisma.user.update.mockResolvedValue({
        id: 'user-1',
        balanceCents: 1000,
      });

      await service.handleDepositWebhook('{}', 'sig');

      expect(prisma.user.update).toHaveBeenCalledWith({
        where: { id: 'user-1' },
        data: { balanceCents: { increment: 1000 } },
      });
    });

    it.each([0, NaN])(
      'fails the deposit instead of blindly crediting it when the webhook reports an unusable amount (%p)',
      async (priceAmountCents) => {
        // A webhook with no usable reported amount (a gateway bug, a
        // malformed replay, or a compromised secret) used to make the
        // mismatch check `reportedCents > 0 && ...` false, skipping both
        // this large-mismatch FAILED path and the warn-log, and crediting
        // the full requestedCents with zero verification money moved.
        gateway.parseWebhook.mockReturnValue({
          gatewayPaymentId: 'payment-1',
          status: 'finished',
          priceAmountCents,
        });
        prisma.pendingDeposit.findUnique.mockResolvedValue({
          id: 'dep-1',
          status: 'WAITING',
          userId: 'user-1',
          amountCents: 1000,
        });

        await service.handleDepositWebhook('{}', 'sig');

        expect(prisma.pendingDeposit.updateMany).toHaveBeenCalledWith({
          where: { id: 'dep-1', status: { not: 'FINISHED' } },
          data: { status: 'FAILED' },
        });
        expect(prisma.user.update).not.toHaveBeenCalled();
        expect(prisma.transaction.create).not.toHaveBeenCalled();
      },
    );

    it('maps a non-finished gateway status onto the deposit and stops', async () => {
      gateway.parseWebhook.mockReturnValue({
        gatewayPaymentId: 'payment-1',
        status: 'expired',
        priceAmountCents: 1000,
      });
      prisma.pendingDeposit.findUnique.mockResolvedValue({
        id: 'dep-1',
        status: 'WAITING',
        userId: 'user-1',
        amountCents: 1000,
      });

      await service.handleDepositWebhook('{}', 'sig');

      expect(prisma.pendingDeposit.updateMany).toHaveBeenCalledWith({
        where: { id: 'dep-1', status: { not: 'FINISHED' } },
        data: { status: 'EXPIRED' },
      });
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });
});
