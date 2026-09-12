import { FraudDetectionCron } from './fraud-detection.cron';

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
        findFirst: jest.fn().mockResolvedValue(null),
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
      prisma.fraudFlag.findFirst.mockResolvedValue({ id: 'existing-flag' });

      await cron.detect();

      expect(prisma.fraudFlag.create).not.toHaveBeenCalled();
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
