import { BadRequestException, NotFoundException } from '@nestjs/common';
import { RentalsService } from './rentals.service';
import {
  RentalError,
  RentalErrorCode,
  RentalNotFoundError,
} from './rental-error';

/**
 * Covers TESTING_STRATEGY.md §3 priority #2 (RentalsService) — the
 * "no code, no charge" guarantee is the whole business model's trust
 * mechanism, so every rejection path (insufficient balance, unknown
 * service, max-price, concurrency limit) needs its own assertion, not
 * just the happy path.
 */
describe('RentalsService', () => {
  let prisma: any;
  let providerRouter: any;
  let pollingQueue: any;
  let service: RentalsService;

  const service_ = {
    id: 'svc-1',
    code: 'craigslist',
    basePriceCents: 10,
    isActive: true,
    rentMinutes: 7,
  };
  const user = { id: 'user-1', balanceCents: 1000, rentalLimit: 20 };
  const providerAccount = { id: 'provider-1', providerName: 'mock' };
  const mapping = { providerServiceCode: 'craigslist', providerCostCents: 4 };
  let adapter: any;

  beforeEach(() => {
    prisma = {
      service: { findUnique: jest.fn() },
      user: { findUniqueOrThrow: jest.fn(), updateMany: jest.fn() },
      rental: {
        count: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      siteSetting: {
        upsert: jest.fn().mockResolvedValue({
          id: 'singleton',
          shortTermResendSurchargePercent: 60,
        }),
      },
      transaction: { create: jest.fn() },
      // ADR-007: reserveNumber() now batches this into one findMany() keyed
      // by providerAccountId instead of one findUnique() per candidate —
      // this default dynamically returns a mapping row for every requested
      // account id, matching the old per-call findUnique(mapping) default
      // every existing test here relied on; the one "no mapping" test
      // overrides it to [] explicitly.
      providerServiceMap: {
        findMany: jest.fn(
          ({ where }: { where: { providerAccountId: { in: string[] } } }) =>
            Promise.resolve(
              where.providerAccountId.in.map((providerAccountId: string) => ({
                ...mapping,
                providerAccountId,
              })),
            ),
        ),
        // Only read by the dto.providerAccountId (pinned) branch — defaults
        // to a matching mapping for whichever account id is asked about,
        // same "always resolves" convention as findMany above; the "not
        // mapped" test overrides this to null explicitly.
        findUnique: jest.fn(
          ({
            where,
          }: {
            where: {
              serviceId_providerAccountId: { providerAccountId: string };
            };
          }) =>
            Promise.resolve({
              ...mapping,
              providerAccountId:
                where.serviceId_providerAccountId.providerAccountId,
            }),
        ),
      },
      outboxEvent: {
        create: jest.fn().mockResolvedValue({ id: 'outbox-1' }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: jest.fn(
        async (callback: (tx: unknown) => Promise<unknown>) => callback(prisma),
      ),
    };
    adapter = {
      name: 'mock',
      supportsLongTerm: true,
      getNumber: jest.fn().mockResolvedValue({
        providerActivationId: 'act-1',
        phoneNumber: '15550001111',
        costCents: 0,
      }),
      cancel: jest.fn().mockResolvedValue(undefined),
    };
    providerRouter = {
      getAvailable: jest
        .fn()
        .mockResolvedValue([{ adapter, account: providerAccount }]),
      getByProviderName: jest.fn().mockReturnValue(adapter),
    };
    pollingQueue = { add: jest.fn() };
    service = new RentalsService(prisma, providerRouter, pollingQueue);
  });

  describe('create', () => {
    it('rejects an unknown service code', async () => {
      prisma.service.findUnique.mockResolvedValue(null);

      await expect(
        service.create('user-1', { serviceCode: 'not-a-real-service' }),
      ).rejects.toThrow(
        new RentalNotFoundError(
          RentalErrorCode.UNKNOWN_SERVICE,
          'Unknown or inactive service',
        ),
      );
    });

    it('rejects an inactive service the same as an unknown one', async () => {
      prisma.service.findUnique.mockResolvedValue({
        ...service_,
        isActive: false,
      });

      await expect(
        service.create('user-1', { serviceCode: 'craigslist' }),
      ).rejects.toThrow(
        new RentalNotFoundError(
          RentalErrorCode.UNKNOWN_SERVICE,
          'Unknown or inactive service',
        ),
      );
    });

    it('rejects when the service price exceeds the caller-supplied max_price', async () => {
      prisma.service.findUnique.mockResolvedValue(service_); // basePriceCents: 10

      await expect(
        service.create('user-1', {
          serviceCode: 'craigslist',
          maxPriceCents: 5,
        }),
      ).rejects.toThrow(new RentalError(RentalErrorCode.MAX_PRICE_EXCEEDED));
    });

    /**
     * ADR-006 defense-in-depth: CreateRentalDto's own @IsInt()/@IsPositive()
     * decorators only run for callers that go through Nest's ValidationPipe
     * — a caller that builds this object by hand (as legacy-api.controller.ts
     * used to, before its own fix) could still pass a non-finite value.
     * unitCostCents > NaN/Infinity comparisons must never silently pass.
     */
    it.each([NaN, Infinity, -Infinity])(
      'rejects a non-finite maxPriceCents (%s) instead of silently disabling the cap',
      async (nonFiniteValue) => {
        prisma.service.findUnique.mockResolvedValue(service_);

        await expect(
          service.create('user-1', {
            serviceCode: 'craigslist',
            maxPriceCents: nonFiniteValue,
          }),
        ).rejects.toThrow(new RentalError(RentalErrorCode.MAX_PRICE_EXCEEDED));
      },
    );

    it('rejects when the user cannot afford the service', async () => {
      prisma.service.findUnique.mockResolvedValue(service_);
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...user,
        balanceCents: 5,
      });

      await expect(
        service.create('user-1', { serviceCode: 'craigslist' }),
      ).rejects.toThrow(new RentalError(RentalErrorCode.NOT_ENOUGH_BALANCE));
    });

    it.each(['admin', 'staff'])(
      'rejects a %s account even when it can otherwise afford the service — admin/staff are operational accounts, not customers',
      async (role) => {
        prisma.service.findUnique.mockResolvedValue(service_);
        prisma.user.findUniqueOrThrow.mockResolvedValue({ ...user, role });

        await expect(
          service.create('user-1', { serviceCode: 'craigslist' }),
        ).rejects.toThrow(new RentalError(RentalErrorCode.ADMIN_CANNOT_RENT));
      },
    );

    it('rejects once the user is at their concurrent-rental limit', async () => {
      prisma.service.findUnique.mockResolvedValue(service_);
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        ...user,
        rentalLimit: 2,
      });
      prisma.rental.count.mockResolvedValue(2);

      await expect(
        service.create('user-1', { serviceCode: 'craigslist' }),
      ).rejects.toThrow(
        new RentalError(RentalErrorCode.TOO_MANY_ACTIVE_RENTALS),
      );
      // The limit check runs inside the Serializable transaction, alongside
      // the insert it's meant to close the race with — not as an upfront read.
      expect(prisma.$transaction).toHaveBeenCalled();
      expect(prisma.rental.create).not.toHaveBeenCalled();
    });

    it('rejects when no active provider has a mapping for this service', async () => {
      prisma.service.findUnique.mockResolvedValue(service_);
      prisma.user.findUniqueOrThrow.mockResolvedValue(user);
      prisma.rental.count.mockResolvedValue(0);
      prisma.providerServiceMap.findMany.mockResolvedValue([]);

      await expect(
        service.create('user-1', { serviceCode: 'craigslist' }),
      ).rejects.toThrow(
        new RentalNotFoundError(
          RentalErrorCode.NO_PROVIDER_MAPPING,
          'Service not available from any active provider',
        ),
      );
    });

    it('fails over to the next active provider when the first one errors', async () => {
      const failingAdapter = {
        name: 'sms-man',
        getNumber: jest.fn().mockRejectedValue(new Error('provider is down')),
        cancel: jest.fn(),
      };
      const failingAccount = { id: 'provider-0', providerName: 'sms-man' };
      providerRouter.getAvailable.mockResolvedValue([
        { adapter: failingAdapter, account: failingAccount },
        { adapter, account: providerAccount },
      ]);
      prisma.service.findUnique.mockResolvedValue(service_);
      prisma.user.findUniqueOrThrow.mockResolvedValue(user);
      prisma.rental.count.mockResolvedValue(0);
      prisma.rental.create.mockResolvedValue({
        id: 'rental-1',
        phoneNumber: '15550001111',
        costCents: 10,
        status: 'WAITING',
        expiresAt: new Date(),
        service: { name: 'Craigslist' },
        smsCodes: [],
      });

      const result = await service.create('user-1', {
        serviceCode: 'craigslist',
      });

      expect(result).toMatchObject({ id: 'rental-1' });
      expect(failingAdapter.getNumber).toHaveBeenCalled();
      expect(adapter.getNumber).toHaveBeenCalled();
      expect(prisma.rental.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            providerAccountId: providerAccount.id,
          }),
        }),
      );
    });

    it('tries the cheapest mapped provider first, regardless of the router order', async () => {
      const expensiveAdapter = {
        name: 'tellabot',
        getNumber: jest.fn(),
        cancel: jest.fn(),
      };
      const expensiveAccount = {
        id: 'provider-expensive',
        providerName: 'tellabot',
      };
      const cheapAccount = { id: 'provider-cheap', providerName: 'durian-rcs' };
      const cheapAdapter = {
        name: 'durian-rcs',
        getNumber: jest.fn().mockResolvedValue({
          providerActivationId: 'act-1',
          phoneNumber: '15550002222',
          costCents: 0,
        }),
        cancel: jest.fn(),
      };
      // Router returns the expensive provider first (newest-first order).
      providerRouter.getAvailable.mockResolvedValue([
        { adapter: expensiveAdapter, account: expensiveAccount },
        { adapter: cheapAdapter, account: cheapAccount },
      ]);
      prisma.providerServiceMap.findMany.mockResolvedValue([
        {
          serviceId: service_.id,
          providerAccountId: expensiveAccount.id,
          providerServiceCode: 'x',
          providerCostCents: 169,
        },
        {
          serviceId: service_.id,
          providerAccountId: cheapAccount.id,
          providerServiceCode: 'y',
          providerCostCents: 22,
        },
      ]);
      prisma.service.findUnique.mockResolvedValue(service_);
      prisma.user.findUniqueOrThrow.mockResolvedValue(user);
      prisma.rental.count.mockResolvedValue(0);
      prisma.rental.create.mockResolvedValue({
        id: 'rental-1',
        phoneNumber: '15550002222',
        costCents: 10,
        status: 'WAITING',
        expiresAt: new Date(),
        service: { name: 'Craigslist' },
        smsCodes: [],
      });

      await service.create('user-1', { serviceCode: 'craigslist' });

      expect(cheapAdapter.getNumber).toHaveBeenCalled();
      expect(expensiveAdapter.getNumber).not.toHaveBeenCalled();
    });

    it('skips a mapped provider that does not support long-term rentals, without ever calling its getNumber()', async () => {
      const durianAdapter = {
        name: 'durian-rcs',
        supportsLongTerm: false,
        getNumber: jest.fn(),
        cancel: jest.fn(),
      };
      const durianAccount = {
        id: 'provider-durian',
        providerName: 'durian-rcs',
      };
      providerRouter.getAvailable.mockResolvedValue([
        { adapter: durianAdapter, account: durianAccount },
        { adapter, account: providerAccount },
      ]);
      const ltrService = { ...service_, ltrDailyPriceCents: 20 };
      prisma.service.findUnique.mockResolvedValue(ltrService);
      prisma.user.findUniqueOrThrow.mockResolvedValue(user);
      prisma.user.updateMany = jest.fn().mockResolvedValue({ count: 1 });
      prisma.transaction = { create: jest.fn() };
      prisma.rental.count.mockResolvedValue(0);
      prisma.rental.create.mockResolvedValue({
        id: 'rental-1',
        phoneNumber: '15550001111',
        costCents: 20,
        status: 'WAITING',
        expiresAt: new Date(),
        service: { name: 'Craigslist' },
        smsCodes: [],
      });

      const result = await service.create('user-1', {
        serviceCode: 'craigslist',
        isLtr: true,
      });

      expect(result).toMatchObject({ id: 'rental-1' });
      expect(durianAdapter.getNumber).not.toHaveBeenCalled();
      expect(adapter.getNumber).toHaveBeenCalled();
      expect(prisma.rental.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            providerAccountId: providerAccount.id,
          }),
        }),
      );
    });

    describe('dto.areaCode (state selection)', () => {
      it('rejects when no active provider supports area-code-scoped reservation', async () => {
        // The default `adapter` fixture has no supportsAreaCode flag at all.
        prisma.service.findUnique.mockResolvedValue(service_);
        prisma.user.findUniqueOrThrow.mockResolvedValue(user);
        prisma.rental.count.mockResolvedValue(0);

        await expect(
          service.create('user-1', {
            serviceCode: 'craigslist',
            areaCode: '212',
          }),
        ).rejects.toThrow(
          new RentalError(
            RentalErrorCode.AREA_CODE_NOT_SUPPORTED,
            'AREA_CODE_NOT_SUPPORTED: no active provider can reserve a number for a specific area code right now',
          ),
        );
        expect(adapter.getNumber).not.toHaveBeenCalled();
      });

      it('only tries area-code-capable providers, skipping a cheaper one that cannot honour it', async () => {
        const cheapAdapter = {
          name: 'durian-rcs',
          getNumber: jest.fn(),
          cancel: jest.fn(),
        };
        const cheapAccount = {
          id: 'provider-cheap',
          providerName: 'durian-rcs',
        };
        const tellabotAdapter = {
          name: 'tellabot',
          supportsAreaCode: true,
          getNumber: jest.fn().mockResolvedValue({
            providerActivationId: 'act-1',
            phoneNumber: '15550003333',
            costCents: 0,
          }),
          cancel: jest.fn(),
        };
        const tellabotAccount = {
          id: 'provider-tellabot',
          providerName: 'tellabot',
        };
        providerRouter.getAvailable.mockResolvedValue([
          { adapter: cheapAdapter, account: cheapAccount },
          { adapter: tellabotAdapter, account: tellabotAccount },
        ]);
        prisma.providerServiceMap.findMany.mockResolvedValue([
          {
            serviceId: service_.id,
            providerAccountId: cheapAccount.id,
            providerServiceCode: 'x',
            providerCostCents: 4,
          },
          {
            serviceId: service_.id,
            providerAccountId: tellabotAccount.id,
            providerServiceCode: 'y',
            providerCostCents: 18,
          },
        ]);
        prisma.service.findUnique.mockResolvedValue(service_);
        prisma.user.findUniqueOrThrow.mockResolvedValue(user);
        prisma.rental.count.mockResolvedValue(0);
        prisma.rental.create.mockResolvedValue({
          id: 'rental-1',
          phoneNumber: '15550003333',
          costCents: 10,
          status: 'WAITING',
          expiresAt: new Date(),
          service: { name: 'Craigslist' },
          smsCodes: [],
        });

        await service.create('user-1', {
          serviceCode: 'craigslist',
          areaCode: '212',
        });

        expect(cheapAdapter.getNumber).not.toHaveBeenCalled();
        expect(tellabotAdapter.getNumber).toHaveBeenCalledWith(
          tellabotAccount.id,
          expect.objectContaining({ areaCode: '212' }),
        );
      });
    });

    describe('dto.providerAccountId (pinned provider from the price list)', () => {
      it('uses only the pinned provider, even when a cheaper one is also active', async () => {
        const cheapAdapter = {
          name: 'durian-rcs',
          getNumber: jest.fn(),
          cancel: jest.fn(),
        };
        const cheapAccount = {
          id: 'provider-cheap',
          providerName: 'durian-rcs',
        };
        providerRouter.getAvailable.mockResolvedValue([
          { adapter: cheapAdapter, account: cheapAccount },
          { adapter, account: providerAccount },
        ]);
        prisma.service.findUnique.mockResolvedValue(service_);
        prisma.user.findUniqueOrThrow.mockResolvedValue(user);
        prisma.rental.count.mockResolvedValue(0);
        prisma.rental.create.mockResolvedValue({
          id: 'rental-1',
          phoneNumber: '15550001111',
          costCents: 10,
          status: 'WAITING',
          expiresAt: new Date(),
          service: { name: 'Craigslist' },
          smsCodes: [],
        });

        await service.create('user-1', {
          serviceCode: 'craigslist',
          providerAccountId: providerAccount.id,
        });

        expect(cheapAdapter.getNumber).not.toHaveBeenCalled();
        expect(adapter.getNumber).toHaveBeenCalled();
      });

      it("charges the pinned provider's own real price (its mapping's providerCostCents + margin), not the service's cheapest-derived basePriceCents", async () => {
        // service_.basePriceCents is 10; the pinned mapping's own cost (see
        // the shared `mapping` fixture: providerCostCents: 4) plus the
        // standard 10-cent margin is 14 — a real provider costing more than
        // the service's own cheapest-derived default, exactly the case a
        // customer picking a non-cheapest row off the price list hits.
        prisma.service.findUnique.mockResolvedValue(service_);
        prisma.user.findUniqueOrThrow.mockResolvedValue(user);
        prisma.rental.count.mockResolvedValue(0);
        prisma.rental.create.mockResolvedValue({
          id: 'rental-1',
          phoneNumber: '15550001111',
          costCents: 14,
          status: 'WAITING',
          expiresAt: new Date(),
          service: { name: 'Craigslist' },
          smsCodes: [],
        });

        await service.create('user-1', {
          serviceCode: 'craigslist',
          providerAccountId: providerAccount.id,
        });

        expect(prisma.rental.create).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({ costCents: 14 }),
          }),
        );
      });

      it('rejects, with no failover, when the pinned provider is not an active candidate', async () => {
        prisma.service.findUnique.mockResolvedValue(service_);
        prisma.user.findUniqueOrThrow.mockResolvedValue(user);
        prisma.rental.count.mockResolvedValue(0);

        await expect(
          service.create('user-1', {
            serviceCode: 'craigslist',
            providerAccountId: 'provider-does-not-exist',
          }),
        ).rejects.toThrow(
          new RentalError(
            RentalErrorCode.PROVIDER_NOT_AVAILABLE,
            'PROVIDER_NOT_AVAILABLE: the selected provider is no longer active or no longer carries this service',
          ),
        );
        expect(adapter.getNumber).not.toHaveBeenCalled();
      });

      it('rejects, with no failover, when the pinned provider itself fails', async () => {
        adapter.getNumber.mockRejectedValue(new Error('out of numbers'));
        prisma.service.findUnique.mockResolvedValue(service_);
        prisma.user.findUniqueOrThrow.mockResolvedValue(user);
        prisma.rental.count.mockResolvedValue(0);

        await expect(
          service.create('user-1', {
            serviceCode: 'craigslist',
            providerAccountId: providerAccount.id,
          }),
        ).rejects.toThrow(
          new RentalError(
            RentalErrorCode.PROVIDER_NOT_AVAILABLE,
            'PROVIDER_NOT_AVAILABLE: the selected provider could not fulfil this request right now',
          ),
        );
        expect(prisma.rental.create).not.toHaveBeenCalled();
      });
    });

    it('rejects when every active provider fails', async () => {
      adapter.getNumber.mockRejectedValue(new Error('out of numbers'));
      prisma.service.findUnique.mockResolvedValue(service_);
      prisma.user.findUniqueOrThrow.mockResolvedValue(user);
      prisma.rental.count.mockResolvedValue(0);

      await expect(
        service.create('user-1', { serviceCode: 'craigslist' }),
      ).rejects.toThrow(
        new RentalError(
          RentalErrorCode.NO_NUMBERS_AVAILABLE,
          'NO_NUMBERS_AVAILABLE: no provider could fulfil this request right now',
        ),
      );
      expect(prisma.rental.create).not.toHaveBeenCalled();
    });

    it('creates the rental at the service price and schedules the first poll — never charges up front', async () => {
      prisma.service.findUnique.mockResolvedValue(service_);
      prisma.user.findUniqueOrThrow.mockResolvedValue(user);
      prisma.rental.count.mockResolvedValue(0);
      prisma.rental.create.mockResolvedValue({
        id: 'rental-1',
        phoneNumber: '15550001111',
        costCents: 10,
        status: 'WAITING',
        expiresAt: new Date(),
        service: { name: 'Craigslist' },
        smsCodes: [],
      });

      const result = await service.create('user-1', {
        serviceCode: 'craigslist',
      });

      expect(result).toMatchObject({
        id: 'rental-1',
        status: 'WAITING',
        code: null,
        costCents: 10,
      });
      // The rental record is created with the service's retail price, not the provider's wholesale cost.
      expect(prisma.rental.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ costCents: 10 }),
        }),
      );
      expect(pollingQueue.add).toHaveBeenCalledWith(
        'poll',
        { rentalId: 'rental-1' },
        expect.objectContaining({ delay: 3000, jobId: 'poll_rental-1' }),
      );
    });

    /**
     * ADR-005 regression coverage: previously, a failed enqueuePolling()
     * call (Redis down/slow) after persistRentalTx() had already committed
     * left the rental permanently orphaned AND rolled back nothing —
     * create() would throw and its catch block would cancel the just-
     * reserved provider number, even though the Rental row (and, for LTR,
     * the balance charge) had already committed and could never actually
     * be un-committed by that cancel call. The fix: the outbox row written
     * inside persistRentalTx() is the real durability guarantee, so a
     * fast-path enqueue failure must be swallowed, not thrown.
     */
    describe('the fast-path poll enqueue (ADR-005)', () => {
      beforeEach(() => {
        prisma.service.findUnique.mockResolvedValue(service_);
        prisma.user.findUniqueOrThrow.mockResolvedValue(user);
        prisma.rental.count.mockResolvedValue(0);
        prisma.rental.create.mockResolvedValue({
          id: 'rental-1',
          phoneNumber: '15550001111',
          costCents: 10,
          status: 'WAITING',
          expiresAt: new Date(),
          service: { name: 'Craigslist' },
          smsCodes: [],
        });
      });

      it('writes the rental.poll.enqueue outbox event inside the same transaction as the rental row', async () => {
        await service.create('user-1', { serviceCode: 'craigslist' });

        expect(prisma.outboxEvent.create).toHaveBeenCalledWith({
          data: {
            routingKey: 'rental.poll.enqueue',
            payload: { rentalId: 'rental-1', delayMs: 3000 },
          },
        });
      });

      it('claims (publishes) the outbox row itself once the fast-path enqueue succeeds, so the dispatcher skips it', async () => {
        await service.create('user-1', { serviceCode: 'craigslist' });

        expect(prisma.outboxEvent.updateMany).toHaveBeenCalledWith({
          where: { id: 'outbox-1', publishedAt: null },
          data: { publishedAt: expect.any(Date) },
        });
      });

      it('does NOT throw, does NOT cancel the provider number, and still returns the rental when the fast-path enqueue fails — the outbox already guarantees delivery', async () => {
        pollingQueue.add.mockRejectedValueOnce(new Error('redis unavailable'));

        const result = await service.create('user-1', {
          serviceCode: 'craigslist',
        });

        expect(result).toMatchObject({ id: 'rental-1', status: 'WAITING' });
        expect(adapter.cancel).not.toHaveBeenCalled();
        // Never got to claim the row since the enqueue itself failed —
        // it's left unpublished for OutboxDispatcherCron to pick up.
        expect(prisma.outboxEvent.updateMany).not.toHaveBeenCalled();
      });

      /**
       * Found via a live Redis-outage simulation, not this mocked suite —
       * a fully unreachable (not just erroring) Redis leaves ioredis's
       * command promise neither resolved nor rejected for a long time
       * (its offline queue + retry strategy keeps trying), which would
       * hang the entire rental-creation request indefinitely without this
       * timeout race. Real regression coverage: pollingQueue.add() here
       * never settles at all, exactly like the live hang.
       */
      it('does not hang the request when the fast-path enqueue never settles (Redis unreachable, not just erroring) — times out and still returns the rental', async () => {
        jest.useFakeTimers();
        pollingQueue.add.mockReturnValue(new Promise(() => {})); // never settles

        const resultPromise = service.create('user-1', {
          serviceCode: 'craigslist',
        });
        await jest.advanceTimersByTimeAsync(2_000); // past FAST_PATH_TIMEOUT_MS
        const result = await resultPromise;

        expect(result).toMatchObject({ id: 'rental-1', status: 'WAITING' });
        expect(adapter.cancel).not.toHaveBeenCalled();
        expect(prisma.outboxEvent.updateMany).not.toHaveBeenCalled();

        jest.useRealTimers();
      });
    });
  });

  describe('cancel', () => {
    it('throws NotFoundException for a rental that does not belong to this user', async () => {
      prisma.rental.findFirst.mockResolvedValue(null);

      await expect(service.cancel('user-1', 'rental-x')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('refuses to cancel a rental that already resolved (RECEIVED/EXPIRED/etc.)', async () => {
      prisma.rental.findFirst.mockResolvedValue({
        id: 'rental-1',
        status: 'RECEIVED',
        providerActivationId: 'act-1',
        providerAccountId: providerAccount.id,
        providerAccount,
      });

      await expect(service.cancel('user-1', 'rental-1')).rejects.toThrow(
        new BadRequestException('ACCESS_READY'),
      );
      expect(prisma.rental.updateMany).not.toHaveBeenCalled();
    });

    it('cancels a WAITING rental at the provider that actually fulfilled it — no charge', async () => {
      const expiresAt = new Date(Date.now() + 60_000);
      prisma.rental.findFirst.mockResolvedValue({
        id: 'rental-1',
        status: 'WAITING',
        expiresAt,
        providerActivationId: 'act-1',
        providerAccountId: providerAccount.id,
        providerAccount,
      });
      prisma.rental.updateMany.mockResolvedValue({ count: 1 });

      const result = await service.cancel('user-1', 'rental-1');

      expect(result).toEqual({ success: true });
      expect(providerRouter.getByProviderName).toHaveBeenCalledWith('mock');
      expect(adapter.cancel).toHaveBeenCalledWith(providerAccount.id, 'act-1');
      expect(prisma.rental.updateMany).toHaveBeenCalledWith({
        where: { id: 'rental-1', status: 'WAITING', expiresAt },
        data: { status: 'CANCELLED' },
      });
    });

    /**
     * ADR-007 regression coverage — the actual bug: the final write here
     * used to be an unconditional prisma.rental.update(), which would
     * silently overwrite a rental RentalPollingProcessor had already
     * claimed as RECEIVED (code arrived, charged) — hiding a real charge
     * and blocking admin-payments.service.ts's refundRental().
     */
    it('still resolves { success: true } without throwing, and never calls the provider, when the rental already resolved (e.g. RECEIVED)', async () => {
      const expiresAt = new Date(Date.now() + 60_000);
      prisma.rental.findFirst.mockResolvedValue({
        id: 'rental-1',
        status: 'WAITING',
        expiresAt,
        providerActivationId: 'act-1',
        providerAccountId: providerAccount.id,
        providerAccount,
      });
      prisma.rental.updateMany.mockResolvedValue({ count: 0 });

      const result = await service.cancel('user-1', 'rental-1');

      expect(result).toEqual({ success: true });
      expect(prisma.rental.updateMany).toHaveBeenCalledWith({
        where: { id: 'rental-1', status: 'WAITING', expiresAt },
        data: { status: 'CANCELLED' },
      });
      // Claimed before calling the provider now (previously the other way
      // around) — a lost claim means some other writer already resolved
      // this rental, so there's nothing left to cancel at the provider, and
      // doing so anyway would release/reject a number that charge still
      // stands for.
      expect(adapter.cancel).not.toHaveBeenCalled();
    });

    /**
     * ADR-008 regression coverage — the actual bug: the claim here used to
     * guard on status alone. resend() claims WAITING→WAITING (a NEW
     * expiresAt, same status string) to charge for another code — a
     * status-only guard still matched after that, silently overwriting the
     * just-paid-for resend back to CANCELLED. The charge stood, no new code
     * would ever arrive, and CANCELLED isn't refundable through
     * admin-payments.service.ts's refundRental() either — an unrecoverable
     * charge. Keying the claim on the exact expiresAt read at the top of
     * cancel() closes this: a resend() that already moved it forward makes
     * this claim fail instead of silently succeeding.
     */
    it('does not overwrite, and does not touch the provider for, a rental that resend() already renewed (moved expiresAt forward)', async () => {
      const staleExpiresAt = new Date(Date.now() + 60_000);
      prisma.rental.findFirst.mockResolvedValue({
        id: 'rental-1',
        status: 'WAITING',
        expiresAt: staleExpiresAt,
        providerActivationId: 'act-1',
        providerAccountId: providerAccount.id,
        providerAccount,
      });
      // Simulates losing the race: resend() already claimed WAITING→WAITING
      // with a new expiresAt, so this claim (keyed on the stale value read
      // above) matches zero rows.
      prisma.rental.updateMany.mockResolvedValue({ count: 0 });

      const result = await service.cancel('user-1', 'rental-1');

      expect(result).toEqual({ success: true });
      expect(prisma.rental.updateMany).toHaveBeenCalledWith({
        where: { id: 'rental-1', status: 'WAITING', expiresAt: staleExpiresAt },
        data: { status: 'CANCELLED' },
      });
      // Must not release/reject the number resend() just paid to keep.
      expect(adapter.cancel).not.toHaveBeenCalled();
    });
  });

  describe('resend', () => {
    const rentalFixture = {
      id: 'rental-1',
      userId: 'user-1',
      status: 'WAITING',
      isLtr: false,
      expiresAt: new Date(Date.now() + 60_000),
      costCents: 10,
      phoneNumber: '15550001111',
      autoRenew: false,
      createdAt: new Date(),
      service: {
        id: 'svc-1',
        name: 'Craigslist',
        code: 'craigslist',
        multipleSms: true,
        rentMinutes: 7,
      },
    };

    it('throws NotFoundException for a rental that does not belong to this user', async () => {
      prisma.rental.findFirst.mockResolvedValue(null);
      await expect(service.resend('user-1', 'rental-x')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rejects an LTR rental — resend is short-term only', async () => {
      prisma.rental.findFirst.mockResolvedValue({
        ...rentalFixture,
        isLtr: true,
      });
      await expect(service.resend('user-1', 'rental-1')).rejects.toThrow(
        'Long-term rentals renew automatically each day at the same price — this is only for short-term rentals.',
      );
    });

    it('rejects a service that does not support requesting another code', async () => {
      prisma.rental.findFirst.mockResolvedValue({
        ...rentalFixture,
        service: { ...rentalFixture.service, multipleSms: false },
      });
      await expect(service.resend('user-1', 'rental-1')).rejects.toThrow(
        'This service does not support requesting another code.',
      );
    });

    it('rejects an expired rental', async () => {
      prisma.rental.findFirst.mockResolvedValue({
        ...rentalFixture,
        expiresAt: new Date(Date.now() - 1000),
      });
      await expect(service.resend('user-1', 'rental-1')).rejects.toThrow(
        'This rental is no longer active — rent a new number instead.',
      );
    });

    it('rejects a rental that is neither WAITING nor RECEIVED', async () => {
      prisma.rental.findFirst.mockResolvedValue({
        ...rentalFixture,
        status: 'CANCELLED',
      });
      await expect(service.resend('user-1', 'rental-1')).rejects.toThrow(
        'This rental is no longer active — rent a new number instead.',
      );
    });

    /**
     * ADR-007 regression coverage — the actual bug: resend() charged before
     * claiming the rental's own state transition, so two concurrent resends
     * for the same rental could both pass the checks above and both charge.
     */
    it('rejects the second of two concurrent resends (lost the state-transition claim) without touching the balance', async () => {
      prisma.rental.findFirst.mockResolvedValue(rentalFixture);
      prisma.rental.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.resend('user-1', 'rental-1')).rejects.toThrow(
        'This rental is no longer active — rent a new number instead.',
      );
      expect(prisma.user.updateMany).not.toHaveBeenCalled();
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it('rejects when the balance cannot cover the surcharge, after already claiming (and rolling back) the transition', async () => {
      prisma.rental.findFirst.mockResolvedValue(rentalFixture);
      prisma.rental.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.updateMany.mockResolvedValue({ count: 0 });

      await expect(service.resend('user-1', 'rental-1')).rejects.toThrow(
        'Not enough balance for another code.',
      );
      expect(prisma.transaction.create).not.toHaveBeenCalled();
    });

    it('claims the transition, charges the surcharge, and re-enqueues polling on success', async () => {
      prisma.rental.findFirst.mockResolvedValue(rentalFixture);
      prisma.rental.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.updateMany.mockResolvedValue({ count: 1 });
      prisma.user.findUniqueOrThrow.mockResolvedValue({
        id: 'user-1',
        balanceCents: 984,
      });
      prisma.rental.findUniqueOrThrow.mockResolvedValue({
        ...rentalFixture,
        smsCodes: [],
      });

      const result = await service.resend('user-1', 'rental-1');

      expect(prisma.rental.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'rental-1',
          status: { in: ['WAITING', 'RECEIVED'] },
          expiresAt: rentalFixture.expiresAt,
        },
        data: { status: 'WAITING', expiresAt: expect.any(Date) },
      });
      // costCents 10 * (100 + 60% surcharge) / 100 = 16
      expect(prisma.user.updateMany).toHaveBeenCalledWith({
        where: { id: 'user-1', balanceCents: { gte: 16 } },
        data: { balanceCents: { decrement: 16 } },
      });
      expect(prisma.transaction.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            type: 'RENTAL_CHARGE',
            amountCents: -16,
          }),
        }),
      );
      expect(pollingQueue.add).toHaveBeenCalledWith(
        'poll',
        { rentalId: 'rental-1' },
        expect.objectContaining({ delay: expect.any(Number) }),
      );
      expect(result).toMatchObject({ id: 'rental-1', chargeCents: 16 });
    });
  });
});
