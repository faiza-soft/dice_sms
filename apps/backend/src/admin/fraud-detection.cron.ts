import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';

// Any account past this point in a 1h window is well beyond normal manual
// use — RentalsService's own per-account concurrent-rental cap (default 20)
// already limits how many can be simultaneously WAITING, so hitting this
// many *creations* in an hour means either automation or someone burning
// through that cap repeatedly.
const RENTAL_VELOCITY_THRESHOLD = 20;
const RENTAL_VELOCITY_WINDOW_MS = 60 * 60 * 1000;

// Organic referral activity is slow (a person occasionally tells a friend);
// this many *new* referred signups under one referrer's code within a day
// looks like a ring being spun up on purpose, not word of mouth. Deliberately
// looser than RENTAL_VELOCITY_THRESHOLD's "well beyond normal" bar — a
// referral ring is worth a look well before it reaches rental-abuse scale.
const REFERRAL_VELOCITY_THRESHOLD = 5;
const REFERRAL_VELOCITY_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Flags three patterns for admin review at /admin/fraud — never acts on its
 * own findings (no auto-ban), matching docs/11-maintenance/known-limitations.md's
 * "No Fraud/Risk Automation" recommended fix. All three are cheap to
 * compute from data this app already collects for other reasons
 * (User.signupIp from the self-referral guard, Rental.createdAt,
 * Referral.createdAt).
 *
 * Idempotent by design: never creates a second OPEN flag of the same type
 * for the same user, so re-running hourly doesn't spam duplicates — a
 * user who keeps triggering a pattern just sits under their one still-open
 * flag until an admin dismisses it (or the underlying signup/behavior
 * naturally stops mattering).
 */
@Injectable()
export class FraudDetectionCron {
  private readonly logger = new Logger(FraudDetectionCron.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async detect(): Promise<void> {
    // Each pass isolated — one throwing (e.g. a transient DB error partway
    // through its own loop) previously aborted detect() entirely, silently
    // skipping whichever passes hadn't run yet for that hour.
    await this.runDetectionPass('detectSharedSignupIps', () =>
      this.detectSharedSignupIps(),
    );
    await this.runDetectionPass('detectRentalVelocity', () =>
      this.detectRentalVelocity(),
    );
    await this.runDetectionPass('detectReferralVelocity', () =>
      this.detectReferralVelocity(),
    );
  }

  private async runDetectionPass(
    name: string,
    fn: () => Promise<void>,
  ): Promise<void> {
    try {
      await fn();
    } catch (err) {
      this.logger.error(
        `Fraud detection pass "${name}" failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /**
   * Groups active (non-deleted) users by signupIp — any IP with more than
   * one account behind it is worth a look. Flags every account in the
   * group except the earliest-created one, on the assumption that's the
   * original account and the rest are the ones actually worth reviewing.
   */
  private async detectSharedSignupIps(): Promise<void> {
    const users = await this.prisma.user.findMany({
      where: { signupIp: { not: null }, deletedAt: null },
      select: { id: true, email: true, signupIp: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    const byIp = new Map<string, typeof users>();
    for (const user of users) {
      const ip = user.signupIp!;
      const group = byIp.get(ip);
      if (group) group.push(user);
      else byIp.set(ip, [user]);
    }

    for (const [ip, group] of byIp) {
      if (group.length < 2) continue;
      const [, ...suspects] = group; // skip the earliest-created account in the group

      for (const suspect of suspects) {
        const existing = await this.prisma.fraudFlag.findFirst({
          where: {
            userId: suspect.id,
            type: 'SHARED_SIGNUP_IP',
            status: 'OPEN',
          },
        });
        if (existing) continue;

        const otherEmails = group
          .filter((u) => u.id !== suspect.id)
          .map((u) => u.email);
        await this.prisma.fraudFlag.create({
          data: {
            userId: suspect.id,
            type: 'SHARED_SIGNUP_IP',
            detail: `Signed up from the same IP as ${otherEmails.length} other account${otherEmails.length === 1 ? '' : 's'}: ${otherEmails.join(', ')}`,
            meta: { ip, sharedWithEmails: otherEmails },
          },
        });
        this.logger.log(
          `Flagged ${suspect.email} — shared signup IP with ${otherEmails.length} other account(s)`,
        );
      }
    }
  }

  /** Users with an unusually high rental-creation rate in the last hour. */
  private async detectRentalVelocity(): Promise<void> {
    const since = new Date(Date.now() - RENTAL_VELOCITY_WINDOW_MS);
    const grouped = await this.prisma.rental.groupBy({
      by: ['userId'],
      where: { createdAt: { gte: since } },
      _count: { _all: true },
    });

    for (const g of grouped) {
      if (g._count._all < RENTAL_VELOCITY_THRESHOLD) continue;

      const existing = await this.prisma.fraudFlag.findFirst({
        where: { userId: g.userId, type: 'RENTAL_VELOCITY', status: 'OPEN' },
      });
      if (existing) continue;

      const user = await this.prisma.user.findUnique({
        where: { id: g.userId },
        select: { email: true },
      });
      await this.prisma.fraudFlag.create({
        data: {
          userId: g.userId,
          type: 'RENTAL_VELOCITY',
          detail: `Created ${g._count._all} rentals in the last hour`,
          meta: {
            rentalCount: g._count._all,
            windowMs: RENTAL_VELOCITY_WINDOW_MS,
          },
        },
      });
      this.logger.log(
        `Flagged ${user?.email ?? g.userId} — ${g._count._all} rentals in the last hour`,
      );
    }
  }

  /**
   * Flags the *referrer*, not the referred accounts — they're the one
   * whose code is being run through repeatedly and the one who'd collect
   * the resulting commission. Deliberately independent of signup IP: this
   * is the pattern detectSharedSignupIps() can't see on its own — a ring
   * signing up through different IPs/VPNs/devices still shares the one
   * thing that can't be varied away, the referrer's own code.
   */
  private async detectReferralVelocity(): Promise<void> {
    const since = new Date(Date.now() - REFERRAL_VELOCITY_WINDOW_MS);
    const grouped = await this.prisma.referral.groupBy({
      by: ['referrerId'],
      where: { createdAt: { gte: since } },
      _count: { _all: true },
    });

    for (const g of grouped) {
      if (g._count._all < REFERRAL_VELOCITY_THRESHOLD) continue;

      const existing = await this.prisma.fraudFlag.findFirst({
        where: {
          userId: g.referrerId,
          type: 'REFERRAL_VELOCITY',
          status: 'OPEN',
        },
      });
      if (existing) continue;

      const user = await this.prisma.user.findUnique({
        where: { id: g.referrerId },
        select: { email: true },
      });
      await this.prisma.fraudFlag.create({
        data: {
          userId: g.referrerId,
          type: 'REFERRAL_VELOCITY',
          detail: `${g._count._all} new referred signups in the last 24 hours`,
          meta: {
            referralCount: g._count._all,
            windowMs: REFERRAL_VELOCITY_WINDOW_MS,
          },
        },
      });
      this.logger.log(
        `Flagged ${user?.email ?? g.referrerId} — ${g._count._all} referred signups in the last 24h`,
      );
    }
  }
}
