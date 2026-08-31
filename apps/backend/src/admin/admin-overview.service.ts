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

    const [
      totalUsers,
      activeRentals,
      todaysCharges,
      primaryProvider,
      newUsersThisWeek,
      pendingSuggestions,
      rentalsLast30d,
      receivedRentalsLast30d,
      recentTransactions,
      providers,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.rental.count({ where: { status: 'WAITING' } }),
      this.prisma.transaction.aggregate({
        where: { type: 'RENTAL_CHARGE', createdAt: { gte: startOfToday } },
        _sum: { amountCents: true },
      }),
      this.prisma.providerAccount.findFirst({ where: { isActive: true }, orderBy: { priority: 'asc' } }),
      this.prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo } } }),
      this.prisma.serviceSuggestion.count({ where: { status: 'PENDING' } }),
      this.prisma.rental.count({ where: { createdAt: { gte: thirtyDaysAgo } } }),
      // "Received" = actually got an SMS code, same criterion the client dashboard's own success-rate stat uses (StatsClient/DashboardStats: rentals with smsCodes.length > 0) — not just status, so a rental awaiting a code isn't counted as failed.
      this.prisma.rental.count({ where: { createdAt: { gte: thirtyDaysAgo }, smsCodes: { some: {} } } }),
      this.prisma.transaction.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: { user: { select: { email: true } } },
      }),
      this.prisma.providerAccount.findMany({
        orderBy: { priority: 'asc' },
        select: { id: true, providerName: true, isActive: true, healthStatus: true, liveBalanceCents: true },
      }),
    ]);

    return {
      totalUsers,
      activeRentals,
      // RENTAL_CHARGE is stored as a negative amount from the user's perspective; flip the sign for "revenue".
      todaysRevenueCents: -(todaysCharges._sum.amountCents ?? 0),
      primaryProvider: primaryProvider
        ? { name: primaryProvider.providerName, liveBalanceCents: primaryProvider.liveBalanceCents, healthStatus: primaryProvider.healthStatus }
        : null,
      newUsersThisWeek,
      pendingSuggestions,
      rentalSuccessRate: rentalsLast30d > 0 ? Math.round((receivedRentalsLast30d / rentalsLast30d) * 100) : null,
      recentActivity: recentTransactions.map((tx) => ({
        id: tx.id,
        type: tx.type,
        amountCents: tx.amountCents,
        createdAt: tx.createdAt,
        userEmail: tx.user.email,
      })),
      providers: providers.map((p) => ({
        id: p.id,
        name: p.providerName,
        isActive: p.isActive,
        healthStatus: p.healthStatus,
        liveBalanceCents: p.liveBalanceCents,
      })),
    };
  }

  /**
   * Platform-wide daily revenue + rental count for the Overview trend chart.
   * Bucketed here (not client-side, unlike the per-user Rentals chart) —
   * across every user this can be thousands of rows for a 90-day window,
   * far more than is reasonable to ship to the browser just to sum locally.
   * Anchored in UTC for the same reason the client-side rental chart is:
   * local midnight drifts to the wrong UTC calendar day for viewers ahead
   * of UTC.
   */
  async getTrend(windowDays: number) {
    const days = VALID_WINDOWS.includes(windowDays) ? windowDays : 7;
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const startDate = new Date(today.getTime() - (days - 1) * DAY_MS);

    const [charges, rentals] = await Promise.all([
      this.prisma.transaction.findMany({
        where: { type: 'RENTAL_CHARGE', createdAt: { gte: startDate } },
        select: { createdAt: true, amountCents: true },
      }),
      this.prisma.rental.findMany({
        where: { createdAt: { gte: startDate } },
        select: { createdAt: true },
      }),
    ]);

    const buckets = Array.from({ length: days }, (_, i) => {
      const d = new Date(startDate.getTime() + i * DAY_MS);
      return { date: d.toISOString().slice(0, 10), revenueCents: 0, rentalCount: 0 };
    });
    const byKey = new Map(buckets.map((b) => [b.date, b]));

    for (const c of charges) {
      const bucket = byKey.get(c.createdAt.toISOString().slice(0, 10));
      // RENTAL_CHARGE is stored as a negative amount from the user's perspective — flip the sign for "revenue", same as getStats() above.
      if (bucket) bucket.revenueCents += -c.amountCents;
    }
    for (const r of rentals) {
      const bucket = byKey.get(r.createdAt.toISOString().slice(0, 10));
      if (bucket) bucket.rentalCount += 1;
    }

    return { days, points: buckets };
  }
}
