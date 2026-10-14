import { Inject, Injectable, Logger } from '@nestjs/common';
import { DepositStatus, Prisma, TransactionType } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { PAYMENT_GATEWAY } from './interfaces/payment-gateway.interface';
import type { PaymentGateway } from './interfaces/payment-gateway.interface';
import { isKnownCallingCodePrefix } from '../rentals/calling-codes';
import {
  WalletError,
  WalletErrorCode,
  WalletNotFoundError,
} from './wallet-error';

const GATEWAY_TO_DEPOSIT_STATUS: Record<string, DepositStatus> = {
  waiting: DepositStatus.WAITING,
  confirming: DepositStatus.CONFIRMING,
  finished: DepositStatus.FINISHED,
  failed: DepositStatus.FAILED,
  expired: DepositStatus.EXPIRED,
};

/** Wallet page tab strip → the exact transaction type(s) each tab shows. */
const TAB_TYPE_MAP: Record<string, TransactionType[]> = {
  deposits: [TransactionType.DEPOSIT],
  rentals: [TransactionType.RENTAL_CHARGE],
  refunds: [TransactionType.RENTAL_REFUND],
  referrals: [TransactionType.REFERRAL_COMMISSION],
};

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PAYMENT_GATEWAY) private readonly gateway: PaymentGateway,
  ) {}

  /**
   * totalDepositedCents/totalSpentCents/transactionCounts are real
   * aggregates over this user's full transaction history (not just the 20
   * most recent rows returned in `transactions`) — the Wallet page's stat
   * cards and tab-strip counts read directly off these.
   */
  async getWallet(userId: string) {
    const [user, transactions, deposited, spent, byType] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id: userId } }),
      this.prisma.transaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.transaction.aggregate({
        where: { userId, type: TransactionType.DEPOSIT },
        _sum: { amountCents: true },
      }),
      this.prisma.transaction.aggregate({
        where: { userId, type: TransactionType.RENTAL_CHARGE },
        _sum: { amountCents: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['type'],
        where: { userId },
        _count: { _all: true },
      }),
    ]);

    const countOf = (types: TransactionType[]) =>
      byType
        .filter((row) => types.includes(row.type))
        .reduce((sum, row) => sum + row._count._all, 0);

    return {
      balanceCents: user.balanceCents,
      transactions,
      totalDepositedCents: deposited._sum.amountCents ?? 0,
      // RENTAL_CHARGE rows are stored negative (they debit the balance).
      totalSpentCents: Math.abs(spent._sum.amountCents ?? 0),
      transactionCounts: {
        all: byType.reduce((sum, row) => sum + row._count._all, 0),
        deposits: countOf(TAB_TYPE_MAP.deposits),
        rentals: countOf(TAB_TYPE_MAP.rentals),
        refunds: countOf(TAB_TYPE_MAP.refunds),
        referrals: countOf(TAB_TYPE_MAP.referrals),
      },
    };
  }

  /**
   * Real pagination for the Wallet page's transaction table (docs C-09:
   * previously capped at the 20 most recent, no way to page further back).
   * `tab` pins an exact transaction type (the Wallet page's tab strip);
   * `search` is free text, matched against either the type's name (so
   * typing "refund" works even on the "All" tab) or the rental's service
   * name stored in meta (e.g. "telegram") — there's no single description
   * column, since each transaction type carries a different meta shape.
   */
  async getTransactionHistory(
    userId: string,
    { page = 1, limit = 20, search = '', country = '' }: ListQueryDto,
    tab?: string,
  ) {
    const explicitTypes = tab ? TAB_TYPE_MAP[tab] : undefined;
    const trimmedSearch = search.trim();

    const matchingTypes =
      !explicitTypes && trimmedSearch
        ? Object.values(TransactionType).filter((t) =>
            t.toLowerCase().includes(trimmedSearch.toLowerCase()),
          )
        : undefined;

    // meta.service is stored with the Service table's own casing (e.g.
    // "WhatsApp") and Prisma's JSON string_contains has no case-insensitive
    // mode in this schema's generated types — so resolve the search term
    // against Service.name (a plain string column, where insensitive
    // `contains` does work) first, then match transactions against each
    // real, correctly-cased name that came back. Also matches on the
    // gateway's own payment id, so the Payments page's "search by
    // transaction ID" is a real filter, not just a Rentals-page leftover.
    let serviceNameFilter: Prisma.TransactionWhereInput | undefined;
    if (trimmedSearch) {
      const matchingServices = await this.prisma.service.findMany({
        where: { name: { contains: trimmedSearch, mode: 'insensitive' } },
        select: { name: true },
      });
      const serviceOr = matchingServices.length
        ? matchingServices.map(({ name }) => ({
            meta: { path: ['service'], string_contains: name },
          }))
        : [{ meta: { path: ['service'], string_contains: trimmedSearch } }]; // no service matched — fall back to a literal (case-sensitive) match
      serviceNameFilter = {
        OR: [
          ...serviceOr,
          {
            meta: {
              path: ['gatewayPaymentId'],
              string_contains: trimmedSearch,
            },
          },
        ],
      };
    }

    // Transaction has no phoneNumber/country of its own — a Rental Charge's
    // only link back to the number that earned it is meta.rentalId (loose
    // JSON, not a real relation). Country filtering therefore only ever
    // matches RENTAL_CHARGE transactions; deposits/refunds/referrals have no
    // country concept and correctly drop out of the results while a country
    // filter is active, rather than being silently ignored.
    let countryFilter: Prisma.TransactionWhereInput | undefined;
    const countryPrefix = isKnownCallingCodePrefix(country) ? country : '';
    if (countryPrefix) {
      const matchingRentals = await this.prisma.rental.findMany({
        where: { userId, phoneNumber: { startsWith: countryPrefix } },
        select: { id: true },
      });
      countryFilter = matchingRentals.length
        ? {
            OR: matchingRentals.map(({ id }) => ({
              meta: { path: ['rentalId'], equals: id },
            })),
          }
        : { id: '__no_match__' }; // no rental in this country — force zero results instead of matching everything
    }

    const andConditions: Prisma.TransactionWhereInput[] = [];
    if (explicitTypes) andConditions.push({ type: { in: explicitTypes } });
    if (trimmedSearch && serviceNameFilter) {
      andConditions.push(
        explicitTypes
          ? serviceNameFilter
          : {
              OR: [
                ...(matchingTypes?.length
                  ? [{ type: { in: matchingTypes } }]
                  : []),
                serviceNameFilter,
              ],
            },
      );
    }
    if (countryFilter) andConditions.push(countryFilter);

    const where: Prisma.TransactionWhereInput = {
      userId,
      ...(andConditions.length > 0 ? { AND: andConditions } : {}),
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

  async createDeposit(
    userId: string,
    amountCents: number,
    payCurrency?: string,
  ) {
    // No idempotency key is forwarded to the gateway's createInvoice call
    // (createPayment's own orderId is freshly regenerated on every call
    // anyway, so even forwarding it wouldn't let the gateway recognize a
    // retry as one) — a network blip causing this method to be called twice
    // for what the user experiences as one click could otherwise create two
    // independent, separately-payable invoices. Guarded here instead, fully
    // within our own control: a WAITING deposit for the exact same amount
    // created by this user in the last minute is almost certainly that same
    // retried attempt, not a genuine second, deliberate deposit.
    const DUPLICATE_WINDOW_MS = 60_000;
    const recentDuplicate = await this.prisma.pendingDeposit.findFirst({
      where: {
        userId,
        amountCents,
        status: 'WAITING',
        createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
      },
    });
    if (recentDuplicate) {
      throw new WalletError(
        WalletErrorCode.DUPLICATE_DEPOSIT_ATTEMPT,
        'A deposit for this amount was just started — check your pending deposits before starting another.',
      );
    }

    const orderId = randomUUID();
    const payment = await this.gateway.createPayment(
      orderId,
      amountCents,
      payCurrency,
    );

    // There's no distributed transaction spanning the gateway's own HTTP API
    // and our DB, so a failure here (DB blip, constraint violation) leaves a
    // real invoice at the gateway with no local row pointing back to this
    // user — handleDepositWebhook()'s findUnique() will find nothing when
    // that invoice is eventually paid and silently ignore the webhook
    // (unknown payment id), permanently losing the credit.
    // createPendingDepositWithRetry absorbs the common transient-blip case;
    // log loudly and let the failure propagate so the caller sees the
    // request failed rather than a false success if it still fails.
    try {
      await this.createPendingDepositWithRetry({
        userId,
        gatewayPaymentId: payment.gatewayPaymentId,
        amountCents,
      });
    } catch (err) {
      this.logger.error(
        `Orphaned gateway deposit invoice — gateway created payment ${payment.gatewayPaymentId} (order ${orderId}, user ${userId}, ${amountCents} cents) but the local PendingDeposit row failed to save: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw err;
    }

    return payment;
  }

  /**
   * A transient DB hiccup (connection reset, pool exhaustion) right after
   * the gateway already created a real, payable invoice is the common case
   * behind "orphaned gateway deposit invoice" — there's no distributed
   * transaction spanning the gateway's HTTP API and our DB, so without this
   * retry a single blip permanently lost the credit (handleDepositWebhook's
   * findUnique() finds no row when that invoice is eventually paid). A few
   * short retries absorb the common transient case; a genuinely broken DB
   * still fails the same way as before, loudly, after exhausting them.
   */
  private async createPendingDepositWithRetry(data: {
    userId: string;
    gatewayPaymentId: string;
    amountCents: number;
  }): Promise<void> {
    const MAX_ATTEMPTS = 3;
    const RETRY_DELAY_MS = 300;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        await this.prisma.pendingDeposit.create({ data });
        return;
      } catch (err) {
        if (attempt === MAX_ATTEMPTS) throw err;
        this.logger.warn(
          `PendingDeposit save failed (attempt ${attempt}/${MAX_ATTEMPTS}) for gateway payment ${data.gatewayPaymentId} — retrying: ${err instanceof Error ? err.message : String(err)}`,
        );
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      }
    }
  }

  async handleDepositWebhook(
    rawBody: string,
    signatureHeader: string | undefined,
  ) {
    const result = this.gateway.parseWebhook(rawBody, signatureHeader);

    const deposit = await this.prisma.pendingDeposit.findUnique({
      where: { gatewayPaymentId: result.gatewayPaymentId },
    });
    if (!deposit) return; // unknown payment id — ignore rather than error, gateways retry IPNs

    if (deposit.status === 'FINISHED') return; // fast-path skip — the conditional update below is the real guard

    if (result.status !== 'finished') {
      // ADR-008: guarded the same way the FINISHED-crediting and
      // large-mismatch-FAILED writes below already are — this was a plain
      // unconditional update(). A reordered/retried delivery of an earlier
      // non-terminal webhook (its own read having happened before a
      // separate, later delivery already finished this deposit) could
      // otherwise land here AFTER the FINISHED transaction below committed
      // and silently downgrade status back to e.g. WAITING — reopening the
      // `status !== 'FINISHED'` claim below for a genuine redelivery of the
      // original "finished" event, which payment gateways send routinely
      // for their own reliability guarantee. That would credit the same
      // real-world payment a second time.
      await this.prisma.pendingDeposit.updateMany({
        where: { id: deposit.id, status: { not: 'FINISHED' } },
        data: {
          status:
            GATEWAY_TO_DEPOSIT_STATUS[result.status] ?? DepositStatus.WAITING,
        },
      });
      return;
    }

    // Credit the amount the invoice was actually created for — never the
    // amount echoed back in the webhook. Trusting the webhook's figure means
    // a gateway bug or a leaked webhook secret can inflate a balance to any
    // number (a $50 deposit whose webhook claimed $999 credited $999). On a
    // clean flow the two are equal; a small mismatch is logged, a large one
    // fails the deposit outright.
    const requestedCents = deposit.amountCents;
    const reportedCents = result.priceAmountCents;
    // A non-positive or non-finite reportedCents (0, missing, or a NaN from
    // parseWebhook's Number(parsed.amountUsd) on an unparsable value) used
    // to make `mismatch` false — skipping both the large-mismatch FAILED
    // check below AND the warn-log, crediting the full requestedCents with
    // zero verification that any money actually moved. Treated as
    // untrustworthy here instead: always a mismatch, and always routed into
    // the large-mismatch branch (its own magnitude check can't be trusted
    // against a NaN/non-positive figure either — `Math.abs(NaN - x) >
    // threshold` silently evaluates to false).
    const reportedIsUsable =
      Number.isFinite(reportedCents) && reportedCents > 0;
    const mismatch = !reportedIsUsable || reportedCents !== requestedCents;
    const largeMismatch =
      !reportedIsUsable ||
      Math.abs(reportedCents - requestedCents) >
        Math.max(50, requestedCents * 0.25);
    if (mismatch && largeMismatch) {
      this.logger.error(
        `Deposit ${result.gatewayPaymentId}: webhook reported ${reportedCents}¢ but the invoice was for ${requestedCents}¢ — marking FAILED, not crediting`,
      );
      await this.prisma.pendingDeposit.updateMany({
        where: { id: deposit.id, status: { not: 'FINISHED' } },
        data: { status: DepositStatus.FAILED },
      });
      return;
    }
    if (mismatch) {
      this.logger.warn(
        `Deposit ${result.gatewayPaymentId}: webhook reported ${reportedCents}¢ vs invoice ${requestedCents}¢ — crediting the invoice amount`,
      );
    }

    // Credit what the gateway reports we actually net after its own commission
    // (Plisio only, for now — see MerchantGatewayGateway.parseWebhook()'s
    // netAmountCents) rather than the full invoiced amount — the gateway's fee is no
    // longer absorbed by this business. Capped at requestedCents and never allowed to
    // be <= 0 so a bogus/oversized figure can only ever reduce the credit, never
    // inflate or zero it out; undefined (fee unknown, or a non-Plisio gateway) falls
    // back to the full amount exactly as before this existed.
    const creditCents =
      result.netAmountCents !== undefined &&
      Number.isFinite(result.netAmountCents) &&
      result.netAmountCents > 0 &&
      result.netAmountCents < requestedCents
        ? result.netAmountCents
        : requestedCents;
    const feeCents = requestedCents - creditCents;

    await this.prisma.$transaction(async (tx) => {
      // Conditional on the WHERE clause, not a separate read-then-write —
      // payment gateways retry IPNs aggressively, and this endpoint has no
      // rate limit, so two concurrent deliveries for the same payment can no
      // longer both pass a stale status check and double-credit the balance.
      const claimed = await tx.pendingDeposit.updateMany({
        where: { id: deposit.id, status: { not: 'FINISHED' } },
        data: { status: 'FINISHED' },
      });
      if (claimed.count === 0) return; // another concurrent delivery already finished this deposit

      const user = await tx.user.update({
        where: { id: deposit.userId },
        data: { balanceCents: { increment: creditCents } },
      });

      await tx.transaction.create({
        data: {
          userId: deposit.userId,
          type: 'DEPOSIT',
          amountCents: creditCents,
          balanceAfterCents: user.balanceCents,
          meta: {
            gatewayPaymentId: result.gatewayPaymentId,
            ...(mismatch && { reportedAmountCents: reportedCents }),
            ...(result.payCurrency && { payCurrency: result.payCurrency }),
            ...(feeCents > 0 && { grossAmountCents: requestedCents, feeCents }),
          },
        },
      });
    });
  }

  async transfer(fromUserId: string, toEmail: string, amountCents: number) {
    const fromUser = await this.prisma.user.findUniqueOrThrow({
      where: { id: fromUserId },
    });
    if (!fromUser.transfersEnabled) {
      throw new WalletError(WalletErrorCode.TRANSFERS_DISABLED);
    }
    if (fromUser.email.toLowerCase() === toEmail.toLowerCase()) {
      throw new WalletError(WalletErrorCode.CANNOT_TRANSFER_TO_SELF);
    }

    const toUser = await this.prisma.user.findUnique({
      where: { email: toEmail },
    });
    // Deleted/banned accounts can't log in to ever spend a received transfer
    // — treated the same as "not found" rather than leaking account status.
    if (!toUser || toUser.deletedAt || toUser.isBanned) {
      throw new WalletNotFoundError(
        WalletErrorCode.RECIPIENT_NOT_FOUND,
        'Recipient not found',
      );
    }

    // No idempotency key anywhere in this flow — a double-click or a client
    // retry on a slow connection used to pass this same balance-check twice
    // in a row, debiting the sender and crediting the recipient twice for
    // what was meant to be a single transfer. Same duplicate-submission
    // guard shape as createDeposit() above: a matching TRANSFER_OUT to the
    // same recipient for the same amount within the last minute is almost
    // certainly that same retried click, not a second deliberate transfer.
    const DUPLICATE_WINDOW_MS = 60_000;
    const recentOutgoing = await this.prisma.transaction.findMany({
      where: {
        userId: fromUser.id,
        type: 'TRANSFER_OUT',
        amountCents: -amountCents,
        createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
      },
    });
    const recentDuplicate = recentOutgoing.some(
      (t) =>
        (t.meta as { toEmail?: string } | null)?.toEmail?.toLowerCase() ===
        toEmail.toLowerCase(),
    );
    if (recentDuplicate) {
      throw new WalletError(
        WalletErrorCode.DUPLICATE_TRANSFER_ATTEMPT,
        'A transfer to this recipient for this amount was just sent — check your transaction history before sending another.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      // Conditional on the WHERE clause, not a separate read-then-write —
      // two concurrent transfers racing the same balance can no longer both
      // pass a stale check and overdraft the sender. transfersEnabled is
      // re-checked here too, not just in the pre-check above — previously
      // only the balance was guarded in the WHERE clause, so an admin
      // disabling transfers for this user in the narrow window between the
      // pre-check and this transaction still let an already-in-flight
      // transfer complete.
      const debited = await tx.user.updateMany({
        where: {
          id: fromUser.id,
          balanceCents: { gte: amountCents },
          transfersEnabled: true,
        },
        data: { balanceCents: { decrement: amountCents } },
      });
      if (debited.count === 0) {
        // Distinguish which guard actually lost the race — a stale message
        // (e.g. "not enough balance" when transfers were disabled) would be
        // actively misleading, not just imprecise.
        const current = await tx.user.findUniqueOrThrow({
          where: { id: fromUser.id },
        });
        throw new WalletError(
          current.transfersEnabled
            ? WalletErrorCode.NOT_ENOUGH_BALANCE
            : WalletErrorCode.TRANSFERS_DISABLED,
        );
      }

      const sender = await tx.user.findUniqueOrThrow({
        where: { id: fromUser.id },
      });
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
