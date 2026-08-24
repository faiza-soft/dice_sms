import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminOverviewService {
  constructor(private readonly prisma: PrismaService) {}

  async getStats() {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [totalUsers, activeRentals, todaysCharges, primaryProvider] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.rental.count({ where: { status: 'WAITING' } }),
      this.prisma.transaction.aggregate({
        where: { type: 'RENTAL_CHARGE', createdAt: { gte: startOfToday } },
        _sum: { amountCents: true },
      }),
      this.prisma.providerAccount.findFirst({ where: { isActive: true }, orderBy: { priority: 'asc' } }),
    ]);

    return {
      totalUsers,
      activeRentals,
      // RENTAL_CHARGE is stored as a negative amount from the user's perspective; flip the sign for "revenue".
      todaysRevenueCents: -(todaysCharges._sum.amountCents ?? 0),
      primaryProvider: primaryProvider
        ? { name: primaryProvider.providerName, liveBalanceCents: primaryProvider.liveBalanceCents, healthStatus: primaryProvider.healthStatus }
        : null,
    };
  }
}
