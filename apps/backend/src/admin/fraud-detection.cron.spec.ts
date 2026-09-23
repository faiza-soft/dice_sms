import { Prisma } from '@prisma/client';
import { FraudDetectionCron } from './fraud-detection.cron';

function uniqueConstraintError() {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '5.22.0',
  });
}

/**
 * No spec existed for this cron before — added alongside the fix for the
 * same missing-isolation bug ltr-billing.cron.spec.ts covers: one detection
 * pass throwing used to abort detect() entirely, silently skipping whichever
 * passes hadn't run yet for that hour.
 */
describe('FraudDetectionCron', () => {
  let prisma: any;
  let cron: FraudDetectionCron;

  beforeEach(() => {
    prisma = {
      user: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
      },
      rental: { groupBy: jest.fn().mockResolvedValue([]) },
      referral: { groupBy: jest.fn().mockResolvedValue([]) },
      fraudFlag: {
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn(),
      },
    };
    cron = new FraudDetectionCron(prisma);
  });

  describe('detectSharedSignupIps', () => {
    it('flags every account in a shared-IP group except the earliest-created one', async () => {
      prisma.user.findMany.mockResolvedValue([
        {
          id: 'u1',
          email: 'a@x.com',
          signupIp: '1.1.1.1',
          createdAt: new Date(2026, 0, 1),
        },
        {
          id: 'u2',
          email: 'b@x.com',
          signupIp: '1.1.1.1',
          createdAt: new Date(2026, 0, 2),
        },
        {
          id: 'u3',
          email: 'c@x.com',
          signupIp: '1.1.1.1',
          createdAt: new Date(2026, 0, 3),
        },
      ]);

      await cron.detect();

      expect(prisma.fraudFlag.create).toHaveBeenCalledTimes(2);
      expect(prisma.fraudFlag.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'u2',
            type: 'SHARED_SIGNUP_IP',
          }),
        }),
      );
      expect(prisma.fraudFlag.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'u3',
            type: 'SHARED_SIGNUP_IP',
          }),
        }),
      );
    });

    it('does not flag a user whose signup IP is unique', async () => {
      prisma.user.findMany.mockResolvedValue([
        {
          id: 'u1',
          email: 'a@x.com',
          signupIp: '1.1.1.1',
          createdAt: new Date(),
        },
        {
          id: 'u2',
          email: 'b@x.com',
          signupIp: '2.2.2.2',
          createdAt: new Date(),
        },
      ]);

      await cron.detect();

      expect(prisma.fraudFlag.create).not.toHaveBeenCalled();
    });

    it('bounds the query to a recent window instead of scanning every user ever', async () => {
      await cron.detect();

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            createdAt: { gte: expect.any(Date) },
          }),
        }),
      );
    });

    it('does not create a duplicate flag when one is already OPEN for this user+type', async () => {
      prisma.user.findMany.mockResolvedValue([
        {
          id: 'u1',
          email: 'a@x.com',
          signupIp: '1.1.1.1',
          createdAt: new Date(2026, 0, 1),
        },
        {
          id: 'u2',
          email: 'b@x.com',
          signupIp: '1.1.1.1',
          createdAt: new Date(2026, 0, 2),
        },
      ]);
      prisma.fraudFlag.findMany.mockResolvedValue([{ userId: 'u2' }]);

      await cron.detect();

      expect(prisma.fraudFlag.create).not.toHaveBeenCalled();
    });

    /**
     * ADR-007 regression coverage — the actual bug: one findFirst per
     * suspect inside the loop. Now one batched findMany before it.
     */
    it('batches the existing-flag check into one findMany instead of one findFirst per candidate', async () => {
      prisma.user.findMany.mockResolvedValue([
        {
          id: 'u1',
          email: 'a@x.com',
          signupIp: '1.1.1.1',
          createdAt: new Date(2026, 0, 1),
        },
        {
          id: 'u2',
          email: 'b@x.com',
          signupIp: '1.1.1.1',
          createdAt: new Date(2026, 0, 2),
        },
        {
          id: 'u3',
          email: 'c@x.com',
          signupIp: '1.1.1.1',
          createdAt: new Date(2026, 0, 3),
        },
      ]);

      await cron.detect();

      expect(prisma.fraudFlag.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            userId: { in: ['u2', 'u3'] },
            type: 'SHARED_SIGNUP_IP',
            status: 'OPEN',
          }),
        }),
      );
    });
  });

  describe('detectRentalVelocity', () => {
    it('flags a user at or above the rental-velocity threshold', async () => {
      prisma.rental.groupBy.mockResolvedValue([
        { userId: 'u1', _count: { _all: 20 } },
      ]);
      prisma.user.findUnique.mockResolvedValue({ email: 'a@x.com' });

      await cron.detect();

      expect(prisma.fraudFlag.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'u1',
            type: 'RENTAL_VELOCITY',
          }),
        }),
      );
    });

    it('does not flag a user below the threshold', async () => {
      prisma.rental.groupBy.mockResolvedValue([
        { userId: 'u1', _count: { _all: 19 } },
      ]);

      await cron.detect();

      expect(prisma.fraudFlag.create).not.toHaveBeenCalled();
    });

    it('swallows a lost race against the partial unique index (P2002) instead of aborting the pass', async () => {
      // Two candidates past the threshold; the findFirst fast-path missed a
      // concurrent tick/replica that already flagged the first one, so its
      // create() hits the real DB-level constraint instead.
      prisma.rental.groupBy.mockResolvedValue([
        { userId: 'u1', _count: { _all: 20 } },
        { userId: 'u2', _count: { _all: 25 } },
      ]);
      prisma.user.findUnique.mockResolvedValue({ email: 'x@x.com' });
      prisma.fraudFlag.create
        .mockRejectedValueOnce(uniqueConstraintError())
        .mockResolvedValueOnce(undefined);

      await expect(cron.detect()).resolves.toBeUndefined();

      // The second candidate still got flagged — the race loss on the
      // first didn't abort the rest of this pass's candidates.
      expect(prisma.fraudFlag.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ userId: 'u2' }),
        }),
      );
    });

    it('lets a non-P2002 error from create() propagate to the pass-level catch', async () => {
      prisma.rental.groupBy.mockResolvedValue([
        { userId: 'u1', _count: { _all: 20 } },
      ]);
      prisma.user.findUnique.mockResolvedValue({ email: 'x@x.com' });
      prisma.fraudFlag.create.mockRejectedValue(new Error('connection reset'));

      // detect() itself never throws — runDetectionPass's own try/catch
      // logs it — but the RENTAL_VELOCITY pass's own flagging loop stops
      // rather than treating this the same as a benign lost race.
      await expect(cron.detect()).resolves.toBeUndefined();
    });
  });

  describe('detectReferralVelocity', () => {
    it('flags a referrer at or above the referral-velocity threshold', async () => {
      prisma.referral.groupBy.mockResolvedValue([
        { referrerId: 'r1', _count: { _all: 5 } },
      ]);
      prisma.user.findUnique.mockResolvedValue({ email: 'ref@x.com' });

      await cron.detect();

      expect(prisma.fraudFlag.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            userId: 'r1',
            type: 'REFERRAL_VELOCITY',
          }),
        }),
      );
    });

    it('does not flag a referrer below the threshold', async () => {
      prisma.referral.groupBy.mockResolvedValue([
        { referrerId: 'r1', _count: { _all: 4 } },
      ]);

      await cron.detect();

      expect(prisma.fraudFlag.create).not.toHaveBeenCalled();
    });
  });

  it("one detection pass failing doesn't stop the other passes from running", async () => {
    prisma.user.findMany.mockRejectedValue(new Error('simulated DB error'));
    prisma.rental.groupBy.mockResolvedValue([
      { userId: 'u1', _count: { _all: 20 } },
    ]);
    prisma.referral.groupBy.mockResolvedValue([
      { referrerId: 'r1', _count: { _all: 5 } },
    ]);
    prisma.user.findUnique.mockResolvedValue({ email: 'x@x.com' });

    await cron.detect();

    // detectSharedSignupIps threw (via user.findMany), but the other two
    // passes still ran and flagged their own candidates — proving detect()
    // isolates each pass instead of aborting the whole run on the first
    // failure.
    expect(prisma.fraudFlag.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'RENTAL_VELOCITY' }),
      }),
    );
    expect(prisma.fraudFlag.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ type: 'REFERRAL_VELOCITY' }),
      }),
    );
  });
});
