import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DepositStatus, Prisma, TransactionType } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { PAYMENT_GATEWAY } from './interfaces/payment-gateway.interface';
import type { PaymentGateway } from './interfaces/payment-gateway.interface';

const GATEWAY_TO_DEPOSIT_STATUS: Record<string, DepositStatus> = {
  waiting: DepositStatus.WAITING,
  confirming: DepositStatus.CONFIRMING,
  finished: DepositStatus.FINISHED,
  failed: DepositStatus.FAILED,
  expired: DepositStatus.EXPIRED,
};

@Injectable()
export class WalletService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  async getWallet(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const transactions = await this.prisma.transaction.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return { balanceCents: user.balanceCents, transactions };
  }

  /** Real pagination for the Wallet page's Payment History table (docs C-09: previously capped at the 20 most recent, no way to page further back). */
  async getTransactionHistory(userId: string, { page = 1, limit = 10, search = '' }: ListQueryDto) {
    // TransactionType is an enum column — Prisma has no `contains` for
    // enums, so "search by type" (e.g. typing "referral") is resolved to
    // the matching enum members in application code first.
    const matchingTypes = search
      ? Object.values(TransactionType).filter((t) => t.toLowerCase().includes(search.toLowerCase()))
      : undefined;

    const where: Prisma.TransactionWhereInput = {
      userId,
      ...(matchingTypes && { type: { in: matchingTypes } }),
    };

    const [items, total] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.transaction.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }

  async createDeposit(userId: string, amountCents: number) {
    const orderId = randomUUID();
    const payment = await this.gateway.createPayment(orderId, amountCents);

    await this.prisma.pendingDeposit.create({
      data: {
        userId,
        gatewayPaymentId: payment.gatewayPaymentId,
        amountCents,
      },
    });

    return payment;
  }

  async handleDepositWebhook(rawBody: string, signatureHeader: string | undefined) {
    const result = this.gateway.parseWebhook(rawBody, signatureHeader);

    const deposit = await this.prisma.pendingDeposit.findUnique({
      where: { gatewayPaymentId: result.gatewayPaymentId },
    });
    if (!deposit) return; // unknown payment id — ignore rather than error, gateways retry IPNs

    if (deposit.status === 'FINISHED') return; // already credited, webhook retries are expected

    if (result.status !== 'finished') {
      await this.prisma.pendingDeposit.update({
        where: { id: deposit.id },
        data: { status: GATEWAY_TO_DEPOSIT_STATUS[result.status] ?? DepositStatus.WAITING },
      });
      return;
    }

    await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: deposit.userId },
        data: { balanceCents: { increment: result.priceAmountCents } },
      });

      await tx.transaction.create({
        data: {
          userId: deposit.userId,
          type: 'DEPOSIT',
          amountCents: result.priceAmountCents,
          balanceAfterCents: user.balanceCents,
          meta: { gatewayPaymentId: result.gatewayPaymentId },
        },
      });

      await tx.pendingDeposit.update({
        where: { id: deposit.id },
        data: { status: 'FINISHED' },
      });
    });
  }

  async transfer(fromUserId: string, toEmail: string, amountCents: number) {
    const fromUser = await this.prisma.user.findUniqueOrThrow({ where: { id: fromUserId } });
    if (!fromUser.transfersEnabled) {
      throw new BadRequestException('TRANSFERS_DISABLED');
    }
    if (fromUser.email.toLowerCase() === toEmail.toLowerCase()) {
      throw new BadRequestException('CANNOT_TRANSFER_TO_SELF');
    }

    const toUser = await this.prisma.user.findUnique({ where: { email: toEmail } });
    if (!toUser) {
      throw new NotFoundException('Recipient not found');
    }

    await this.prisma.$transaction(async (tx) => {
      // Conditional on the WHERE clause, not a separate read-then-write —
      // two concurrent transfers racing the same balance can no longer both
      // pass a stale check and overdraft the sender.
      const debited = await tx.user.updateMany({
        where: { id: fromUser.id, balanceCents: { gte: amountCents } },
        data: { balanceCents: { decrement: amountCents } },
      });
      if (debited.count === 0) {
        throw new BadRequestException('NOT_ENOUGH_BALANCE');
      }

      const sender = await tx.user.findUniqueOrThrow({ where: { id: fromUser.id } });
      const recipient = await tx.user.update({
        where: { id: toUser.id },
        data: { balanceCents: { increment: amountCents } },
      });

      await tx.transaction.create({
        data: {
          userId: sender.id,
          type: 'TRANSFER_OUT',
          amountCents: -amountCents,
          balanceAfterCents: sender.balanceCents,
          meta: { toEmail },
        },
      });
      await tx.transaction.create({
        data: {
          userId: recipient.id,
          type: 'TRANSFER_IN',
          amountCents,
          balanceAfterCents: recipient.balanceCents,
          meta: { fromEmail: fromUser.email },
        },
      });
    });

    return { success: true };
  }
}
