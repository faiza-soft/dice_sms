import { AdminOverviewService } from './admin-overview.service';

/**
 * ADR-008 regression coverage — the actual bug: getTrend() pulled every
 * matching Transaction/Rental row (no `take` limit at all, unlike every
 * other hot query in this codebase) and bucketed them in Node. Now
 * aggregated in Postgres via date_trunc+GROUP BY $queryRaw calls.
 */
describe('AdminOverviewService', () => {
  let prisma: any;
  let service: AdminOverviewService;

  beforeEach(() => {
    prisma = { $queryRaw: jest.fn().mockResolvedValue([]) };
    service = new AdminOverviewService(prisma);
  });

  describe('getTrend', () => {
    it('falls back to a 7-day window for an invalid value', async () => {
      const result = await service.getTrend(15);
      expect(result.days).toBe(7);
      expect(result.points).toHaveLength(7);
    });

    it('accepts a valid 30-day window', async () => {
      const result = await service.getTrend(30);
      expect(result.days).toBe(30);
      expect(result.points).toHaveLength(30);
    });

    it('runs both aggregations via $queryRaw, not an unbounded findMany', async () => {
      await service.getTrend(7);
      expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
    });

    it('maps the aggregated revenue and rental-count rows onto the correct date bucket', async () => {
      const today = new Date();
      const dayKey = new Date(
        Date.UTC(
          today.getUTCFullYear(),
          today.getUTCMonth(),
          today.getUTCDate(),
        ),
      );
      prisma.$queryRaw
        .mockResolvedValueOnce([{ day: dayKey, revenueCents: 5000n }])
        .mockResolvedValueOnce([{ day: dayKey, rentalCount: 12n }]);

      const result = await service.getTrend(7);

      const bucket = result.points.find(
        (p: { date: string }) => p.date === dayKey.toISOString().slice(0, 10),
      );
      expect(bucket).toMatchObject({ revenueCents: 5000, rentalCount: 12 });
    });

    it('leaves a day with no rows at zero instead of throwing', async () => {
      const result = await service.getTrend(7);
      expect(
        result.points.every(
          (p: { revenueCents: number; rentalCount: number }) =>
            p.revenueCents === 0 && p.rentalCount === 0,
        ),
      ).toBe(true);
    });
  });
});
