import {
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { DepositStatus, PendingDeposit, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import {
  decryptSecret,
  resolveCredentialsEncryptionKey,
} from '../common/crypto/secret-cipher';
import { resolveSiteUrl } from '../common/site-url';
import { PrismaService } from '../prisma/prisma.service';
import {
  CryptomusClient,
  CryptomusCredentials,
  CryptomusInvoice,
  CryptomusRejectedError,
} from './gateways/cryptomus.client';
import { WalletError, WalletErrorCode } from './wallet-error';

export const CRYPTOMUS = 'cryptomus';

const DUPLICATE_WINDOW_MS = 60_000;
const RECONCILE_INTERVAL_MS = 60_000;
const RECONCILE_BATCH = 20;

type Outcome = 'received' | DepositStatus;

/** https://doc.cryptomus.com/merchant-api/payments/payment-statuses */
const STATUS_MAP: Record<string, Outcome> = {
  // Final, whatever the amount: the customer is credited what arrived.
  paid: 'received',
  paid_over: 'received',
  wrong_amount: 'received',
  // Underpaid, but the invoice is still open for the customer to top up.
  wrong_amount_waiting: 'CONFIRMING',
  process: 'CONFIRMING',
  confirm_check: 'CONFIRMING',
  locked: 'CONFIRMING', // held by Cryptomus' own AML check
  check: 'WAITING',
  cancel: 'EXPIRED',
  fail: 'FAILED',
  system_fail: 'FAILED',
  refund_process: 'FAILED',
  refund_fail: 'FAILED',
  refund_paid: 'FAILED',
};

/**
 * The only way money gets into a wallet automatically. A balance is credited
 * solely on what Cryptomus' own API answers for an order (syncDeposit) — the
 * webhook is just a hint to go and ask, so a forged or replayed one can't
 * credit anything, and a lost one is picked up by reconcile().
 *
 * The customer gets what actually reached our Cryptomus balance: the amount
 * they sent (more or less than they typed) minus the commission.
 */
@Injectable()
export class CryptomusDepositsService {
  private readonly logger = new Logger(CryptomusDepositsService.name);
  private reconciling = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly client: CryptomusClient,
  ) {}

  /** null until an admin has entered both values. Ignores isActive: switching the gateway off must not strand payments already under way. */
  async getCredentials(): Promise<CryptomusCredentials | null> {
    const row = await this.prisma.paymentGatewayConfig.findUnique({
      where: { id: CRYPTOMUS },
    });
    if (!row?.merchantId || !row.apiKeyEncrypted) return null;
    return {
      merchantId: row.merchantId,
      apiKey: decryptSecret(
        row.apiKeyEncrypted,
        resolveCredentialsEncryptionKey(this.config),
      ),
    };
  }

  async isAvailable(): Promise<boolean> {
    const row = await this.prisma.paymentGatewayConfig.findUnique({
      where: { id: CRYPTOMUS },
    });
    return !!(row?.isActive && row.merchantId && row.apiKeyEncrypted);
  }

  async createDeposit(userId: string, amountCents: number) {
    const creds = (await this.isAvailable())
      ? await this.getCredentials()
      : null;
    if (!creds) {
      throw new ServiceUnavailableException(
        'Deposits are temporarily unavailable. Please try again later.',
      );
    }

    // A double-click or network retry gets the same invoice back, not a
    // second payable one.
    const recent = await this.prisma.pendingDeposit.findFirst({
      where: {
        userId,
        amountCents,
        gateway: CRYPTOMUS,
        status: 'WAITING',
        createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (recent?.checkoutUrl) {
      return { depositId: recent.id, checkoutUrl: recent.checkoutUrl };
    }
    if (recent) {
      throw new WalletError(
        WalletErrorCode.DUPLICATE_DEPOSIT_ATTEMPT,
        'A deposit for this amount was just started — wait a moment and try again.',
      );
    }

    // Saved before the invoice exists, so there is never a payable invoice
    // that doesn't point back to a user.
    const orderId = randomUUID();
    const deposit = await this.prisma.pendingDeposit.create({
      data: {
        userId,
        amountCents,
        gateway: CRYPTOMUS,
        gatewayPaymentId: orderId,
      },
    });

    try {
      const apiUrl = this.config
        .get<string>('PUBLIC_API_URL', '')
        .replace(/\/+$/, '');
      const siteUrl = resolveSiteUrl();
      const invoice = await this.client.createInvoice(creds, {
        orderId,
        amountCents,
        // Cryptomus can't reach a local dev machine; reconcile() covers that.
        callbackUrl: apiUrl.startsWith('https://')
          ? `${apiUrl}/wallet/cryptomus/webhook`
          : undefined,
        returnUrl: siteUrl.startsWith('https://')
          ? `${siteUrl}/wallet?checkout=return`
          : undefined,
      });
      if (!invoice.url) throw new Error('no checkout URL in the response');
      await this.prisma.pendingDeposit.update({
        where: { id: deposit.id },
        data: { checkoutUrl: invoice.url },
      });
      return { depositId: deposit.id, checkoutUrl: invoice.url };
    } catch (err) {
      this.logger.error(
        `Could not create a Cryptomus invoice for deposit ${deposit.id}: ${err instanceof Error ? err.message : String(err)}`,
      );
      await this.prisma.pendingDeposit.updateMany({
        where: { id: deposit.id, status: 'WAITING' },
        data: { status: 'FAILED' },
      });
      throw new ServiceUnavailableException(
        'Could not start a deposit right now. Please try again in a few minutes.',
      );
    }
  }

  async getDepositStatus(userId: string, id: string) {
    const deposit = await this.prisma.pendingDeposit.findFirst({
      where: { id, userId },
      select: {
        id: true,
        status: true,
        amountCents: true,
        creditedAmountCents: true,
      },
    });
    if (!deposit) throw new NotFoundException('Deposit not found');
    return deposit;
  }

  async handleWebhook(rawBody: string): Promise<void> {
    const creds = await this.getCredentials();
    if (!creds) {
      throw new ServiceUnavailableException('Cryptomus is not configured');
    }
    const { order_id: orderId } = this.client.verifyWebhook(
      rawBody,
      creds.apiKey,
    );
    if (typeof orderId !== 'string') return;
    const deposit = await this.prisma.pendingDeposit.findUnique({
      where: { gatewayPaymentId: orderId },
    });
    if (!deposit || deposit.gateway !== CRYPTOMUS) return;
    await this.syncDeposit(deposit, creds);
  }

  /** Catches every payment whose webhook never arrived (or can't, on localhost). */
  @Interval(RECONCILE_INTERVAL_MS)
  async reconcile(): Promise<void> {
    if (this.reconciling) return;
    this.reconciling = true;
    try {
      const open = await this.prisma.pendingDeposit.findMany({
        where: {
          gateway: CRYPTOMUS,
          status: { in: ['WAITING', 'CONFIRMING'] },
        },
        orderBy: { updatedAt: 'asc' },
        take: RECONCILE_BATCH,
      });
      if (open.length === 0) return;
      const creds = await this.getCredentials();
      if (!creds) return;
      for (const deposit of open) {
        // Moves it to the back of the queue even if the check below fails, so
        // a few permanently broken rows can't starve the rest.
        await this.prisma.pendingDeposit.updateMany({
          where: { id: deposit.id },
          data: { updatedAt: new Date() },
        });
        try {
          await this.syncDeposit(deposit, creds);
        } catch (err) {
          this.logger.warn(
            `Could not check Cryptomus deposit ${deposit.id}: ${err instanceof Error ? err.message : String(err)}`,
          );
          // Unreachable for one is unreachable for all — try again next tick.
          if (err instanceof ServiceUnavailableException) break;
        }
      }
    } catch (err) {
      this.logger.error(
        `Cryptomus reconcile failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      this.reconciling = false;
    }
  }

  private async syncDeposit(
    deposit: PendingDeposit,
    creds: CryptomusCredentials,
  ): Promise<void> {
    const invoice = await this.client.getInvoice(
      creds,
      deposit.gatewayPaymentId,
    );
    if (invoice.order_id !== deposit.gatewayPaymentId) {
      throw new CryptomusRejectedError('answered for a different order');
    }
    const status = invoice.payment_status ?? invoice.status ?? '';
    const outcome = STATUS_MAP[status];
    if (!outcome) {
      this.logger.warn(
        `Deposit ${deposit.id}: unrecognised Cryptomus status "${status}" — leaving it as is`,
      );
      return;
    }

    if (outcome === 'received') {
      const creditCents = netCents(invoice, status, deposit.amountCents);
      if (creditCents !== null) {
        await this.credit(deposit, invoice, creditCents);
      } else {
        this.logger.error(
          `Deposit ${deposit.id}: can't tell how much was received (status ${status}, payment ${invoice.payment_amount} = ${invoice.payment_amount_usd} USD, merchant ${invoice.merchant_amount}, commission ${invoice.commission}) — not crediting`,
        );
        await this.sendToReview(deposit, invoice);
      }
      return;
    }
    // Never moves a deposit that already reached a decision.
    await this.prisma.pendingDeposit.updateMany({
      where: {
        id: deposit.id,
        reviewedAt: null,
        status: { notIn: ['FINISHED', 'REVIEW'] },
      },
      data: { status: outcome },
    });
  }

  private async credit(
    deposit: PendingDeposit,
    invoice: CryptomusInvoice,
    creditCents: number,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // The conditional claim is what makes this exactly-once: a webhook and
      // reconcile() racing each other can't both get past it.
      const claimed = await tx.pendingDeposit.updateMany({
        where: {
          id: deposit.id,
          reviewedAt: null,
          status: { not: 'FINISHED' },
        },
        data: { status: 'FINISHED', creditedAmountCents: creditCents },
      });
      if (claimed.count === 0) return;
      await creditDeposit(tx, deposit, creditCents, {
        requestedAmountCents: deposit.amountCents,
        grossAmountCents: paidCents(invoice),
        ...(invoice.payer_currency && {
          payCurrency: invoice.payer_currency.toLowerCase(),
        }),
        ...(invoice.txid && { txId: invoice.txid }),
      });
    });
  }

  private async sendToReview(
    deposit: PendingDeposit,
    invoice: CryptomusInvoice,
  ): Promise<void> {
    const reported = paidCents(invoice);
    const moved = await this.prisma.pendingDeposit.updateMany({
      where: {
        id: deposit.id,
        reviewedAt: null,
        status: { notIn: ['FINISHED', 'REVIEW'] },
      },
      data: { status: 'REVIEW', reportedAmountCents: reported },
    });
    if (moved.count === 0) return;
    await this.notifyAdmins(
      deposit.id,
      'A deposit needs review',
      `Expected ${usd(deposit.amountCents)}, received ${usdOrUnknown(reported)}. Decide what to credit on the Payment Gateways page.`,
    );
  }

  /** Best-effort — a lost notification never undoes the money movement. */
  private async notifyAdmins(
    depositId: string,
    title: string,
    body: string,
  ): Promise<void> {
    try {
      const admins = await this.prisma.user.findMany({
        where: { role: 'admin', deletedAt: null },
        select: { id: true },
      });
      if (admins.length === 0) return;
      await this.prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          type: 'DEPOSIT_NEEDS_REVIEW' as const,
          title,
          body,
          meta: { depositId },
        })),
      });
    } catch (err) {
      this.logger.warn(
        `Could not notify admins about deposit ${depositId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}

/** Adds to the balance and writes the ledger row. The caller must already have claimed the deposit in the same transaction. */
export async function creditDeposit(
  tx: Prisma.TransactionClient,
  deposit: Pick<PendingDeposit, 'userId' | 'gatewayPaymentId'>,
  amountCents: number,
  meta: Prisma.InputJsonObject = {},
): Promise<void> {
  const user = await tx.user.update({
    where: { id: deposit.userId },
    data: { balanceCents: { increment: amountCents } },
  });
  await tx.transaction.create({
    data: {
      userId: deposit.userId,
      type: 'DEPOSIT',
      amountCents,
      balanceAfterCents: user.balanceCents,
      meta: {
        gateway: CRYPTOMUS,
        gatewayPaymentId: deposit.gatewayPaymentId,
        ...meta,
      },
    },
  });
}

function paidCents(invoice: CryptomusInvoice): number | null {
  const cents = Math.round(Number(invoice.payment_amount_usd ?? NaN) * 100);
  return cents >= 0 && cents <= 2_147_483_647 ? cents : null;
}

/**
 * What we received in USD cents after commission, or null when Cryptomus'
 * figures don't add up. Only the USD value of the GROSS payment is given, so
 * the commission is applied as the ratio between the two coin amounts.
 */
function netCents(
  invoice: CryptomusInvoice,
  status: string,
  requestedCents: number,
): number | null {
  const grossCents = paidCents(invoice);
  const paid = Number(invoice.payment_amount ?? NaN);
  const received = Number(invoice.merchant_amount ?? NaN);
  if (!grossCents || !(paid > 0) || !(received > 0) || received > paid) {
    return null;
  }
  if (status === 'paid') {
    // "Paid exactly": a USD value far from the request means a misread field.
    if (Math.abs(grossCents - requestedCents) > requestedCents * 0.1) {
      return null;
    }
    if (received < paid * 0.9) return null;
  } else {
    // merchant_amount can still hold the PLANNED figure rather than what
    // arrived, so here it must reconcile with the commission.
    const fee = Number(invoice.commission ?? NaN);
    if (!(Math.abs(received + fee - paid) <= paid * 0.001)) return null;
  }
  // The epsilon keeps 490 from becoming 489 through float error.
  const cents = Math.floor(grossCents * (received / paid) + 1e-6);
  return cents > 0 ? cents : null;
}

function usd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

function usdOrUnknown(cents: number | null): string {
  return cents === null ? 'an unknown amount' : usd(cents);
}
