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

/**
 * Flags two patterns for admin review at /admin/fraud — never acts on its
 * own findings (no auto-ban), matching docs/11-maintenance/known-limitations.md's
 * "No Fraud/Risk Automation" recommended fix. Both patterns are cheap to
 * compute from data this app already collects for other reasons
 * (User.signupIp from the self-referral guard, Rental.createdAt).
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
    await this.detectSharedSignupIps();
    await this.detectRentalVelocity();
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
          where: { userId: suspect.id, type: 'SHARED_SIGNUP_IP', status: 'OPEN' },
        });
        if (existing) continue;

        const otherEmails = group.filter((u) => u.id !== suspect.id).map((u) => u.email);
        await this.prisma.fraudFlag.create({
          data: {
            userId: suspect.id,
            type: 'SHARED_SIGNUP_IP',
            detail: `Signed up from the same IP as ${otherEmails.length} other account${otherEmails.length === 1 ? '' : 's'}: ${otherEmails.join(', ')}`,
            meta: { ip, sharedWithEmails: otherEmails },
          },
        });
        this.logger.log(`Flagged ${suspect.email} — shared signup IP with ${otherEmails.length} other account(s)`);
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

      const user = await this.prisma.user.findUnique({ where: { id: g.userId }, select: { email: true } });
      await this.prisma.fraudFlag.create({
        data: {
          userId: g.userId,
          type: 'RENTAL_VELOCITY',
          detail: `Created ${g._count._all} rentals in the last hour`,
          meta: { rentalCount: g._count._all, windowMs: RENTAL_VELOCITY_WINDOW_MS },
        },
      });
      this.logger.log(`Flagged ${user?.email ?? g.userId} — ${g._count._all} rentals in the last hour`);
    }
  }
}
