import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ManualDepositStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CloudinaryService } from '../uploads/cloudinary.service';
import { AdminAuditService } from './admin-audit.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { CreateManualDepositNetworkDto } from './dto/create-manual-deposit-network.dto';
import { UpdateManualDepositNetworkDto } from './dto/update-manual-deposit-network.dto';
import { ReviewManualDepositDto } from './dto/review-manual-deposit.dto';

/**
 * Admin half of the manual-deposit flow (see docs plan: "Manual Crypto
 * Deposit"). Two unrelated-but-adjacent responsibilities, kept in one
 * service because both are small and only an admin ever touches either:
 *  - CRUD for the ManualDepositNetwork rows AddFundsModal reads from when
 *    SiteSetting.depositMode === 'manual' (admin-managed addresses/QR codes).
 *  - Reviewing a customer's self-reported ManualDeposit claim — the only
 *    place that flow's balance credit actually happens, since there's no
 *    webhook/automated confirmation for a manual send.
 */
@Injectable()
export class AdminManualDepositsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  // ---- Networks ----

  listNetworks() {
    return this.prisma.manualDepositNetwork.findMany({
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async createNetwork(
    adminId: string,
    dto: CreateManualDepositNetworkDto,
  ) {
    const network = await this.prisma.manualDepositNetwork.create({
      data: dto,
    });
    await this.audit.log(adminId, 'manualDeposits.network.create', network.id, {
      coin: network.coin,
      network: network.network,
    });
    return network;
  }

  async updateNetwork(
    adminId: string,
    id: string,
    dto: UpdateManualDepositNetworkDto,
  ) {
    const existing = await this.prisma.manualDepositNetwork.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Network not found');

    const updated = await this.prisma.manualDepositNetwork.update({
      where: { id },
      data: dto,
    });
    await this.audit.log(adminId, 'manualDeposits.network.update', id, {
      ...dto,
    });
    return updated;
  }

  async removeNetwork(adminId: string, id: string) {
    const existing = await this.prisma.manualDepositNetwork.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Network not found');

    // Deactivate, don't delete — a past ManualDeposit still references this
    // row (networkId is a required FK, not nullable), and the review list
    // needs to keep showing which network an old request claimed. Matches
    // Service's own isActive-not-delete convention elsewhere in this app.
    const updated = await this.prisma.manualDepositNetwork.update({
      where: { id },
      data: { isActive: false },
    });
    await this.audit.log(adminId, 'manualDeposits.network.deactivate', id);
    return updated;
  }

  async uploadQrImage(file: { buffer: Buffer }): Promise<{ url: string }> {
    const url = await this.cloudinary.uploadImage(
      file.buffer,
      'dicesms/manual-deposit-qr',
    );
    return { url };
  }

  // ---- Review queue ----

  async listDeposits({ page = 1, limit = 20, status = '' }: ListQueryDto) {
    const validStatuses: string[] = Object.values(ManualDepositStatus);
    const where: Prisma.ManualDepositWhereInput =
      status && validStatuses.includes(status)
        ? { status: status as ManualDepositStatus }
        : {};

    const [rows, total] = await Promise.all([
      this.prisma.manualDeposit.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { id: true, email: true, fullName: true } },
        },
      }),
      this.prisma.manualDeposit.count({ where }),
    ]);
    return paginate(rows, total, page, limit);
  }

  /**
   * The only place a manual deposit's claimed amount actually becomes real
   * balance — there's no webhook for this flow, so this single admin action
   * IS the confirmation. Mirrors AdminPaymentsService.refundRental's own
   * claim-then-credit shape: claim the PENDING row first (closes the
   * double-click/two-admins race), then credit + record + durable-audit
   * inside the same transaction.
   */
  async review(adminId: string, id: string, dto: ReviewManualDepositDto) {
    const deposit = await this.prisma.manualDeposit.findUnique({
      where: { id },
    });
    if (!deposit) throw new NotFoundException('Manual deposit not found');

    if (dto.decision === 'REJECTED') {
      const claimed = await this.prisma.manualDeposit.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'REJECTED',
          reviewedByAdminId: adminId,
          reviewNote: dto.note,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        throw new BadRequestException('This request was already reviewed');
      }
      await this.audit.log(adminId, 'manualDeposits.reject', id, {
        note: dto.note,
      });
      await this.notifyUser(deposit.userId, 'MANUAL_DEPOSIT_REJECTED', {
        title: 'Manual deposit rejected',
        body: dto.note
          ? `Your manual deposit request was rejected: ${dto.note}`
          : 'Your manual deposit request was rejected.',
      });
      return this.prisma.manualDeposit.findUnique({ where: { id } });
    }

    // Defaults to the customer's own claim, unchanged — an admin only ever
    // overrides this when the real (e.g. on-chain-verified) amount differs,
    // which is why every other line below still reads `creditCents`, not
    // `deposit.claimedAmountCents` directly: this is the one place that
    // distinction is decided, everything downstream just follows it.
    const creditCents = dto.approvedAmountCents ?? deposit.claimedAmountCents;

    const result = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.manualDeposit.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'APPROVED',
          approvedAmountCents: creditCents,
          reviewedByAdminId: adminId,
          reviewNote: dto.note,
          reviewedAt: new Date(),
        },
      });
      if (claimed.count === 0) {
        throw new BadRequestException('This request was already reviewed');
      }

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
            manualDepositId: deposit.id,
            txId: deposit.txId,
            claimedAmountCents: deposit.claimedAmountCents,
          },
        },
      });
      await this.audit.logDurable(tx, adminId, 'manualDeposits.approve', id, {
        claimedAmountCents: deposit.claimedAmountCents,
        creditedAmountCents: creditCents,
      });
      return tx.manualDeposit.findUnique({ where: { id } });
    });

    await this.notifyUser(deposit.userId, 'MANUAL_DEPOSIT_APPROVED', {
      title: 'Manual deposit approved',
      body: `Your deposit of $${(creditCents / 100).toFixed(2)} has been credited to your balance.`,
    });
    return result;
  }

  /** Best-effort, same tradeoff as AdminAuditService.log() — a lost notification never undoes the money movement above. */
  private async notifyUser(
    userId: string,
    type: 'MANUAL_DEPOSIT_APPROVED' | 'MANUAL_DEPOSIT_REJECTED',
    message: { title: string; body: string },
  ): Promise<void> {
    try {
      await this.prisma.notification.create({
        data: { userId, type, title: message.title, body: message.body },
      });
    } catch {
      // Logged inside AdminAuditService's own pattern elsewhere; a notification
      // miss here isn't worth a dedicated logger — the money movement already stands.
    }
  }
}
