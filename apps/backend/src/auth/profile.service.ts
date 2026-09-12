import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CloudinaryService } from '../uploads/cloudinary.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { roleOf } from './auth.helpers';

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cloudinary: CloudinaryService,
  ) {}

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    const referredCount = await this.prisma.user.count({
      where: { referredById: userId },
    });
    const earnings = await this.prisma.referral.aggregate({
      where: { referrerId: userId },
      _sum: { totalEarnedCents: true },
    });
    return {
      id: user.id,
      email: user.email,
      avatarUrl: user.avatarUrl,
      fullName: user.fullName,
      backupPhone: user.backupPhone,
      balanceCents: user.balanceCents,
      role: roleOf(user),
      rentalLimit: user.rentalLimit,
      referralCode: user.referralCode,
      createdAt: user.createdAt,
      referredCount,
      totalReferralEarningsCents: earnings._sum.totalEarnedCents ?? 0,
      emailVerified: user.emailVerifiedAt !== null,
      twoFactorEnabled: user.twoFactorEnabled,
      transfersEnabled: user.transfersEnabled,
      // The raw key is never persisted (only its hash) or returned again
      // after the one-time regenerate response — this just tells the
      // Profile page whether a key exists at all, for the masked-vs-empty
      // display.
      hasApiKey: user.apiKeyHash !== null,
    };
  }

  /**
   * Full Name / Backup Phone — these used to be local-only form state on
   * the Profile page with no endpoint behind "Save" at all (docs never
   * claimed otherwise; the frontend comment said so directly). Email
   * itself is deliberately not editable here — it's the login identifier,
   * and changing it needs its own verification flow, which doesn't exist.
   */
  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { fullName: dto.fullName, backupPhone: dto.backupPhone },
      select: { fullName: true, backupPhone: true },
    });
    return user;
  }

  /**
   * Uploads a new profile photo to Cloudinary and swaps User.avatarUrl to
   * point at it — the old image (if any) is simply orphaned on Cloudinary
   * rather than deleted, same tradeoff most avatar-upload flows make to
   * avoid a delete-then-upload race leaving a user with no photo at all if
   * the upload half fails.
   */
  async updateAvatar(
    userId: string,
    file: { buffer: Buffer; mimetype: string; size: number },
  ) {
    const MAX_BYTES = 5 * 1024 * 1024;
    if (!file.mimetype.startsWith('image/')) {
      throw new BadRequestException('AVATAR_MUST_BE_AN_IMAGE');
    }
    if (file.size > MAX_BYTES) {
      throw new BadRequestException('AVATAR_TOO_LARGE');
    }

    const avatarUrl = await this.cloudinary.uploadImage(
      file.buffer,
      'dicesms/avatars',
    );
    await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl },
    });
    return { avatarUrl };
  }

  /**
   * Real per-referral breakdown for the Referrals page's history table —
   * each row is one Referral pair this user is the referrer on. "Rentals
   * Done" and "Status" are both derived from the referred account's own
   * real activity (a rental count and emailVerifiedAt), not invented
   * per-row numbers. "Successful" (in the summary) means the referred user
   * has at least one charged rental — an actual paying customer, not just
   * a signup.
   */
  async myReferrals(
    userId: string,
    {
      page = 1,
      limit = 20,
      search = '',
    }: { page?: number; limit?: number; search?: string },
  ) {
    const trimmedSearch = search.trim();
    const where = {
      referrerId: userId,
      ...(trimmedSearch
        ? {
            referred: {
              email: { contains: trimmedSearch, mode: 'insensitive' as const },
            },
          }
        : {}),
    };

    const [rows, total, successfulReferrals] = await Promise.all([
      this.prisma.referral.findMany({
        where,
        include: {
          referred: {
            select: {
              email: true,
              emailVerifiedAt: true,
              _count: { select: { rentals: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.referral.count({ where }),
      this.prisma.referral.count({
        where: {
          referrerId: userId,
          referred: {
            rentals: { some: { status: { in: ['RECEIVED', 'FINISHED'] } } },
          },
        },
      }),
    ]);

    const items = rows.map((r) => ({
      email: r.referred.email,
      joinedAt: r.createdAt,
      rentalsDone: r.referred._count.rentals,
      status:
        r.referred.emailVerifiedAt !== null
          ? ('verified' as const)
          : ('active' as const),
      commissionEarnedCents: r.totalEarnedCents,
    }));

    return {
      items,
      total,
      page,
      limit,
      pageCount: Math.max(1, Math.ceil(total / limit)),
      successfulReferrals,
    };
  }

  /**
   * Self-service opt-in for peer-to-peer wallet transfers — defaults to
   * false (WalletService.transfer's TRANSFERS_DISABLED guard), and until
   * now nothing anywhere ever set it true, so the Transfer tab was
   * unreachable for every real user (docs/11-maintenance/known-limitations.md).
   */
  async setTransfersEnabled(
    userId: string,
    enabled: boolean,
  ): Promise<{ transfersEnabled: boolean }> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { transfersEnabled: enabled },
      select: { transfersEnabled: true },
    });
    return user;
  }
}
