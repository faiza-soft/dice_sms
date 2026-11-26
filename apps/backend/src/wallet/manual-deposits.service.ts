import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CloudinaryService } from '../uploads/cloudinary.service';
import { CreateManualDepositDto } from './dto/create-manual-deposit.dto';

const SINGLETON_ID = 'singleton';

/**
 * Customer-facing half of the manual-deposit flow (see
 * AdminManualDepositsService for the admin/review half). No automated
 * confirmation exists here by design — submitting a claim only ever creates
 * a PENDING row; nothing credits the user's balance until an admin reviews
 * it, same "manual means manual" boundary AddFundsModal's plan was built
 * around.
 */
@Injectable()
export class ManualDepositsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  async uploadProofImage(file: { buffer: Buffer }): Promise<{ url: string }> {
    const url = await this.cloudinary.uploadImage(
      file.buffer,
      'dicesms/manual-deposit-proofs',
    );
    return { url };
  }

  /**
   * What AddFundsModal needs to decide what to render: the current deposit
   * mode, and — only when it's 'manual' — the active networks to show as
   * cards. Automatic mode never needs a networks query at all.
   */
  async getDepositOptions() {
    const settings = await this.prisma.siteSetting.findUnique({
      where: { id: SINGLETON_ID },
    });
    const mode = settings?.depositMode ?? 'automatic';
    if (mode !== 'manual') {
      return { mode };
    }
    const networks = await this.prisma.manualDepositNetwork.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        coin: true,
        network: true,
        address: true,
        qrImageUrl: true,
      },
    });
    return { mode, networks };
  }

  listOwn(userId: string) {
    return this.prisma.manualDeposit.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }

  async create(userId: string, dto: CreateManualDepositDto) {
    const network = await this.prisma.manualDepositNetwork.findUnique({
      where: { id: dto.networkId },
    });
    if (!network || !network.isActive) {
      throw new BadRequestException(
        'That deposit network is no longer available — refresh and pick another.',
      );
    }

    // Same rationale as WalletService.createDeposit's own duplicate guard —
    // a double-click/impatient resubmit for the exact same claim creates a
    // second PENDING row an admin then has to separately dismiss, not a
    // genuine second deposit.
    const DUPLICATE_WINDOW_MS = 60_000;
    const recentDuplicate = await this.prisma.manualDeposit.findFirst({
      where: {
        userId,
        networkId: dto.networkId,
        claimedAmountCents: dto.claimedAmountCents,
        status: 'PENDING',
        createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) },
      },
    });
    if (recentDuplicate) {
      throw new BadRequestException(
        'A deposit request for this amount was just submitted — check your pending requests before submitting another.',
      );
    }

    const deposit = await this.prisma.manualDeposit.create({
      data: {
        userId,
        networkId: dto.networkId,
        // Snapshot, not a live join — see the schema field comments: an
        // admin editing this network's address/label later must never
        // retroactively change what an already-submitted request shows.
        networkCoin: network.coin,
        networkLabel: network.network,
        networkAddress: network.address,
        claimedAmountCents: dto.claimedAmountCents,
        txId: dto.txId,
        proofImageUrl: dto.proofImageUrl,
      },
    });

    await this.notifyAdmins(userId, deposit.id, dto.claimedAmountCents);
    return deposit;
  }

  /** Best-effort — mirrors ServicePricingService.notifyAdmins's own tradeoff: a lost notification never blocks the request that already created the real row. */
  private async notifyAdmins(
    userId: string,
    depositId: string,
    claimedAmountCents: number,
  ): Promise<void> {
    try {
      const [admins, user] = await Promise.all([
        this.prisma.user.findMany({
          where: { role: 'admin', deletedAt: null },
          select: { id: true },
        }),
        this.prisma.user.findUnique({
          where: { id: userId },
          select: { email: true },
        }),
      ]);
      if (admins.length === 0) return;
      await this.prisma.notification.createMany({
        data: admins.map((a) => ({
          userId: a.id,
          type: 'MANUAL_DEPOSIT_SUBMITTED' as const,
          title: 'New manual deposit request',
          body: `${user?.email ?? 'A customer'} claims a deposit of $${(claimedAmountCents / 100).toFixed(2)} — review it on the Manual Deposits page.`,
          meta: { depositId },
        })),
      });
    } catch {
      // Best-effort — see docstring above.
    }
  }
}
