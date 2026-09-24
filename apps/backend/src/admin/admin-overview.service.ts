import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const VALID_WINDOWS = [7, 30, 90];

@Injectable()
export class AdminOverviewService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats() {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const sevenDaysAgo = new Date(Date.now() - 7 * DAY_MS);
    const thirtyDaysAgo = new Date(Date.now() - 30 * DAY_MS);

    // primaryProvider/providers used to feed the Overview page's "Provider
    // Health" panel, removed earlier this session as not-really-live data —
    // the queries were never cleaned up along with it until now.
    const [
      totalUsers,
      activeRentals,
      todaysCharges,
      newUsersThisWeek,
      rentalsLast30d,
      receivedRentalsLast30d,
      recentTransactions,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.rental.count({ where: { status: 'WAITING' } }),
      this.prisma.transaction.aggregate({
        where: { type: 'RENTAL_CHARGE', createdAt: { gte: startOfToday } },
        _sum: { amountCents: true },
      }),
      this.prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
      this.prisma.rental.count({
        where: { createdAt: { gte: thirtyDaysAgo } },
      }),
      // "Received" = actually got an SMS code, same criterion the client dashboard's own success-rate stat uses (StatsClient/DashboardStats: rentals with smsCodes.length > 0) — not just status, so a rental awaiting a code isn't counted as failed.
      this.prisma.rental.count({
        where: { createdAt: { gte: thirtyDaysAgo }, smsCodes: { some: {} } },
      }),
      this.prisma.transaction.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: { user: { select: { email: true } } },
      }),
    ]);

    return {
      totalUsers,
      activeRentals,
      // RENTAL_CHARGE is stored as a negative amount from the user's perspective; flip the sign for "revenue".
      todaysRevenueCents: -(todaysCharges._sum.amountCents ?? 0),
      newUsersThisWeek,
      rentalSuccessRate:
        rentalsLast30d > 0
          ? Math.round((receivedRentalsLast30d / rentalsLast30d) * 100)
          : null,
      recentActivity: recentTransactions.map((tx) => ({
        id: tx.id,
        type: tx.type,
        amountCents: tx.amountCents,
        createdAt: tx.createdAt,
        userEmail: tx.user.email,
      })),
    };
  }

  /**
   * Platform-wide daily revenue + rental count for the Overview trend chart.
   * Aggregated in Postgres via date_trunc+GROUP BY, not pulled row-by-row
   * and bucketed in Node — across every user, a 90-day window's raw
   * transaction/rental rows had no `take` cap at all (this service is the
   * one hot query in the codebase that hadn't gotten the same
   * defense-in-depth `take` limit every other unbounded findMany already
   * has), so a platform with real volume could pull hundreds of thousands
   * of rows into memory on every admin dashboard load just to sum locally.
   * Anchored in UTC for the same reason the client-side rental chart is:
   * local midnight drifts to the wrong UTC calendar day for viewers ahead
   * of UTC.
   */
  async getTrend(windowDays: number) {
    const days = VALID_WINDOWS.includes(windowDays) ? windowDays : 7;
    const now = new Date();
    const today = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const startDate = new Date(today.getTime() - (days - 1) * DAY_MS);

    const [chargeRows, rentalRows] = await Promise.all([
      this.prisma.$queryRaw<{ day: Date; revenueCents: bigint }[]>`
        SELECT date_trunc('day', "createdAt") AS day, SUM(-"amountCents")::bigint AS "revenueCents"
        FROM "transactions"
        WHERE "type" = 'RENTAL_CHARGE' AND "createdAt" >= ${startDate}
        GROUP BY day
      `,
      this.prisma.$queryRaw<{ day: Date; rentalCount: bigint }[]>`
        SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::bigint AS "rentalCount"
        FROM "rentals"
        WHERE "createdAt" >= ${startDate}
        GROUP BY day
      `,
    ]);

    const buckets = Array.from({ length: days }, (_, i) => {
      const d = new Date(startDate.getTime() + i * DAY_MS);
      return {
        date: d.toISOString().slice(0, 10),
        revenueCents: 0,
        rentalCount: 0,
      };
    });
    const byKey = new Map(buckets.map((b) => [b.date, b]));

    for (const row of chargeRows) {
      const bucket = byKey.get(row.day.toISOString().slice(0, 10));
      if (bucket) bucket.revenueCents = Number(row.revenueCents);
    }
    for (const row of rentalRows) {
      const bucket = byKey.get(row.day.toISOString().slice(0, 10));
      if (bucket) bucket.rentalCount = Number(row.rentalCount);
    }

    return { days, points: buckets };
  }
}
