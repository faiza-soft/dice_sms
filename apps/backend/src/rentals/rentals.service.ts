import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  RentalError,
  RentalErrorCode,
  RentalNotFoundError,
} from './rental-error';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Prisma, RentalStatus, Service, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProviderRouterService } from '../provider/provider-router.service';
import type {
  ProviderAdapter,
  RentedNumber,
} from '../provider/interfaces/provider-adapter.interface';
import { RENTAL_POLLING_QUEUE } from '../queue/queue.module';
import { visibleProviderCodes } from '../provider/provider-codes';
import { sellPriceCents } from '../admin/service-pricing.service';
import { CreateRentalDto } from './dto/create-rental.dto';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { isKnownCallingCodePrefix } from './calling-codes';
import { applyReferralCommission } from './referral-commission';
import { LTR_POLL_INTERVAL_MS } from './processors/rental-polling.processor';

const POLL_INTERVAL_MS = 3_000;

@Injectable()
export class RentalsService {
  private readonly logger = new Logger(RentalsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providerRouter: ProviderRouterService,
    @InjectQueue(RENTAL_POLLING_QUEUE) private readonly pollingQueue: Queue,
  ) {}

  /**
   * Split into four stages (docs/CODE_REVIEW.md L-4) — pure extraction, same
   * order and same transaction boundaries as before:
   *  - resolveServiceAndUser(): every check that doesn't touch a real
   *    provider yet (service/LTR/price/balance).
   *  - reserveNumber(): the failover loop — the only stage that spends a
   *    real, billable number from a real provider.
   *  - persistRentalTx(): the Serializable transaction that atomically
   *    re-checks the concurrent-rental limit, inserts the row, writes the
   *    'rental.poll.enqueue' outbox event durably alongside it, and (for
   *    LTR) charges day 1 upfront.
   *  - enqueuePolling(): a best-effort, low-latency fast path that tries to
   *    schedule the first status check immediately — its failure is not
   *    fatal (ADR-005): the outbox row from persistRentalTx() already
   *    guarantees OutboxDispatcherCron will enqueue it within 5s regardless.
   * The outer try/catch stays here rather than moving into
   * persistRentalTx(), since releasing the reserved number back to the
   * provider on failure needs `rented`/`usedAdapter` from the reservation
   * stage regardless of which later stage actually failed. enqueuePolling()
   * no longer participates in this catch — see its own inner try/catch.
   */
  async create(userId: string, dto: CreateRentalDto) {
    const { service, unitCostCents, user } = await this.resolveServiceAndUser(
      userId,
      dto,
    );
    const { rented, usedAdapter, usedProviderAccountId } =
      await this.reserveNumber(service, dto);

    try {
      // The concurrent-rental-limit check has to run in the same
      // transaction as the insert to actually close the race (two requests
      // reading the same stale count and both passing) — and that means it
      // must happen AFTER the provider call above, since getNumber() is a
      // network round-trip that has no business running inside a
      // Serializable transaction. So: reserve the number first (above),
      // then validate+insert atomically here, and release the number back
      // to the provider below if the reservation loses.
      const { rental, outboxEventId } = await this.persistRentalTx({
        dto,
        service,
        unitCostCents,
        userId,
        user,
        rented,
        usedProviderAccountId,
        usedAdapter,
      });

      // Best-effort fast path, not a correctness requirement: the outbox
      // row committed above already guarantees this rental WILL get polled
      // — OutboxDispatcherCron picks up any row still unpublished on its
      // next tick (within 5s) and enqueues it itself. This direct call just
      // avoids that up-to-5s latency on the common case. A failure here
      // (Redis down/slow) is logged and swallowed, never thrown — there is
      // nothing to compensate: the rental and, for LTR, the balance charge
      // are already durably committed and will still be polled.
      //
      // FAST_PATH_TIMEOUT_MS matters more than it looks (found via a live
      // Redis-outage simulation, not the mocked unit tests, which can't
      // catch this): when Redis is merely slow, ioredis's own command
      // retry rejects in due course, but when it's fully unreachable
      // (connection hangs rather than being actively refused — exactly
      // what a stopped/network-partitioned Redis looks like), ioredis's
      // default enableOfflineQueue + retryStrategy queues the command and
      // keeps retrying indefinitely rather than rejecting — the raw
      // enqueuePolling() call above once hung past two minutes in that
      // exact scenario. Without this race, the entire rental-creation
      // request — the very thing the outbox pattern exists to keep
      // unblocked during a Redis outage — would hang right along with it.
      const FAST_PATH_TIMEOUT_MS = 2_000;
      try {
        const enqueued = this.enqueuePolling(rental, dto, usedAdapter);
        await Promise.race([
          enqueued,
          new Promise((_, reject) =>
            setTimeout(
              () => reject(new Error('fast-path enqueue timed out')),
              FAST_PATH_TIMEOUT_MS,
            ),
          ),
        ]);
        // Prevents an unhandled-rejection warning if the abandoned attempt
        // eventually settles (resolves late once Redis recovers, or
        // rejects for some other reason) after we've already moved on —
        // its outcome no longer matters either way once the race is lost.
        enqueued.catch(() => {});
        // Claim the outbox row so OutboxDispatcherCron doesn't also enqueue
        // it — same conditional-updateMany idiom the dispatcher itself uses
        // to claim a row before acting on it. If this claim loses (count
        // === 0), the dispatcher already claimed and enqueued it first;
        // BullMQ's own jobId-based dedup (poll_${rental.id}) makes a
        // near-simultaneous double-add from both sides a safe no-op too,
        // as long as the first job hasn't already completed+been removed
        // by the time the second .add() call runs.
        await this.prisma.outboxEvent.updateMany({
          where: { id: outboxEventId, publishedAt: null },
          data: { publishedAt: new Date() },
        });
      } catch (enqueueErr) {
        this.logger.warn(
          `Fast-path poll enqueue failed for rental ${rental.id} — the outbox dispatcher will retry within 5s: ${enqueueErr instanceof Error ? enqueueErr.message : String(enqueueErr)}`,
        );
      }

      return this.toDto(rental);
    } catch (err) {
      // Only persistRentalTx() can throw into this catch now — the
      // fast-path enqueue above has its own try/catch and never rethrows
      // (ADR-005). So: either the limit check failed, insufficient balance
      // (LTR), or Postgres itself aborted the transaction for a
      // serialization conflict (two concurrent creates racing the same
      // count) — either way a real number is already allocated from the
      // provider, so release it before erroring out.
      await usedAdapter
        .cancel(usedProviderAccountId, rented.providerActivationId)
        .catch((cancelErr) => {
          this.logger.warn(
            `Failed to release provider number ${rented.providerActivationId} after a failed rental create: ${cancelErr}`,
          );
        });

      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2034'
      ) {
        throw new RentalError(RentalErrorCode.TOO_MANY_ACTIVE_RENTALS);
      }
      throw err;
    }
  }

  private async resolveServiceAndUser(
    userId: string,
    dto: CreateRentalDto,
  ): Promise<{ service: Service; unitCostCents: number; user: User }> {
    const service = await this.prisma.service.findUnique({
      where: { code: dto.serviceCode },
    });
    if (!service || !service.isActive) {
      throw new RentalNotFoundError(
        RentalErrorCode.UNKNOWN_SERVICE,
        'Unknown or inactive service',
      );
    }

    if (dto.isLtr && !service.ltrDailyPriceCents) {
      throw new RentalError(RentalErrorCode.LTR_NOT_AVAILABLE);
    }
    // LTR is billed a day at a time at ltrDailyPriceCents rather than the
    // usual pay-on-success basePriceCents — everywhere below that used to
    // read service.basePriceCents for pricing now reads this instead.
    // Short-term with a pinned provider (dto.providerAccountId — the
    // customer picked a specific row off GET /services/:code/price-options,
    // which can cost more than this service's own cheapest-derived
    // basePriceCents, e.g. a family sibling or a non-cheapest provider)
    // charges that row's own real price instead — otherwise the customer
    // would be charged the cheapest default while we actually pay whatever
    // the pinned provider's wholesale cost is, a real loss on every rental
    // through a pinned provider that isn't already the cheapest one.
    const unitCostCents = dto.isLtr
      ? service.ltrDailyPriceCents!
      : await this.resolvePinnedUnitCostCents(service, dto);

    // Defense in depth (docs/ARCHITECTURE_DECISIONS.md ADR-006): CreateRentalDto
    // itself already validates maxPriceCents (@IsInt() @IsPositive()) whenever
    // a caller goes through Nest's ValidationPipe, but LegacyApiController
    // previously built this object by hand, bypassing that pipe entirely — a
    // non-finite value (NaN/Infinity) would make `unitCostCents > dto.maxPriceCents`
    // always false, silently disabling the cap instead of rejecting the
    // request. That bypass is now fixed at its source, but this comparison
    // must never trust an internal/future caller to have validated first.
    if (dto.maxPriceCents !== undefined) {
      if (!Number.isFinite(dto.maxPriceCents)) {
        throw new RentalError(RentalErrorCode.MAX_PRICE_EXCEEDED);
      }
      if (unitCostCents > dto.maxPriceCents) {
        throw new RentalError(RentalErrorCode.MAX_PRICE_EXCEEDED);
      }
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    // Admin/staff accounts are operational, not customers — they don't carry
    // a real balance and shouldn't be able to spend a real provider number
    // (or hide test rentals inside otherwise-customer-only metrics/limits).
    if (user.role === 'admin' || user.role === 'staff') {
      throw new RentalError(RentalErrorCode.ADMIN_CANNOT_RENT);
    }
    if (user.balanceCents < unitCostCents) {
      throw new RentalError(RentalErrorCode.NOT_ENOUGH_BALANCE);
    }

    return { service, unitCostCents, user };
  }

  /**
   * The real price for dto.providerAccountId's own mapping
   * (sellPriceCents() — the exact figure GET
   * /services/:code/price-options already showed the customer for this
   * row), or service.basePriceCents when no provider is pinned (the
   * original, unchanged default-price path). Falls back to
   * basePriceCents too if the mapping has gone missing since the price
   * list was fetched (provider deactivated, service unmapped) — harmless,
   * since reserveNumberFromPinnedProvider's own check on the exact same
   * mapping throws PROVIDER_NOT_AVAILABLE right after, aborting the whole
   * rental before this figure is ever actually charged.
   */
  private async resolvePinnedUnitCostCents(
    service: Service,
    dto: CreateRentalDto,
  ): Promise<number> {
    if (!dto.providerAccountId) return service.basePriceCents;
    const mapping = await this.prisma.providerServiceMap.findUnique({
      where: {
        serviceId_providerAccountId: {
          serviceId: service.id,
          providerAccountId: dto.providerAccountId,
        },
      },
    });
    return mapping ? sellPriceCents(mapping) : service.basePriceCents;
  }

  /**
   * Automatic failover: try each active ProviderAccount newest-first (see
   * ProviderRouterService.getAvailable() — there's no admin-set priority),
   * moving to the next only if the current one's own getNumber() call
   * throws (network error, out of numbers, etc.) — a provider simply not
   * carrying this service is not a failure worth logging, just skip it.
   *
   * Two opt-in branches, both pinned on purpose (no failover once chosen —
   * see each error code's own comment in rental-error.ts for why):
   *  - dto.providerAccountId (customer picked a specific row off GET
   *    /services/:code/price-options' flat price list): try only that one account.
   *  - dto.areaCode with no providerAccountId (customer picked a state):
   *    narrow the normal candidate list to adapters that actually honour
   *    area-code-scoped reservation (ProviderAdapter.supportsAreaCode),
   *    then fail over among just those as usual.
   */
  private async reserveNumber(
    service: Service,
    dto: CreateRentalDto,
  ): Promise<{
    rented: RentedNumber;
    usedAdapter: ProviderAdapter;
    usedProviderAccountId: string;
  }> {
    if (dto.providerAccountId) {
      return this.reserveNumberFromPinnedProvider(service, dto);
    }

    const allCandidates = await this.providerRouter.getAvailable();
    const candidates = dto.areaCode
      ? allCandidates.filter((c) => c.adapter.supportsAreaCode)
      : allCandidates;
    if (dto.areaCode && candidates.length === 0) {
      throw new RentalError(
        RentalErrorCode.AREA_CODE_NOT_SUPPORTED,
        'AREA_CODE_NOT_SUPPORTED: no active provider can reserve a number for a specific area code right now',
      );
    }
    // One batched query instead of one findUnique per candidate (ADR-007)
    // — candidates.length is small (the configured provider accounts, not
    // an unbounded table) and this whole loop runs synchronously within a
    // single request, so a single point-in-time snapshot here is no less
    // fresh than N sequential reads would have been; it's strictly more
    // consistent (all candidates checked against the same instant) and
    // saves N-1 round-trips. Iteration order/selection logic below is
    // completely unchanged — only how the mapping is looked up.
    const mappings =
      candidates.length > 0
        ? await this.prisma.providerServiceMap.findMany({
            where: {
              serviceId: service.id,
              providerAccountId: {
                in: candidates.map((c) => c.account.id),
              },
            },
          })
        : [];
    const mappingByAccountId = new Map(
      mappings.map((m) => [m.providerAccountId, m]),
    );
    // Cheapest provider first: among the providers mapped to this service,
    // try the lowest providerCostCents first. Stable sort keeps the router's
    // existing order for ties; unmapped providers are skipped in the loop.
    const orderedCandidates = [...candidates].sort(
      (a, b) =>
        (mappingByAccountId.get(a.account.id)?.providerCostCents ??
          Number.MAX_SAFE_INTEGER) -
        (mappingByAccountId.get(b.account.id)?.providerCostCents ??
          Number.MAX_SAFE_INTEGER),
    );

    let mappingFound = false;
    let rented: RentedNumber | undefined;
    let usedAdapter: ProviderAdapter | undefined;
    let usedProviderAccountId: string | undefined;
    const failures: string[] = [];

    for (const candidate of orderedCandidates) {
      const mapping = mappingByAccountId.get(candidate.account.id);
      if (!mapping) continue;
      mappingFound = true;

      if (dto.isLtr && !candidate.adapter.supportsLongTerm) {
        // Fail closed: skip unless the adapter EXPLICITLY declares
        // `supportsLongTerm = true` (see ProviderAdapter.supportsLongTerm).
        // Previously this only excluded `=== false`, so any adapter that
        // simply never set the field (the common case — every adapter
        // except Durian RCS, at the time this was written) was silently
        // treated as LTR-capable by default. LtrBillingCron never re-calls
        // the provider on renewal, it only re-charges and trusts the number
        // is still held at the provider's end — fulfilling an LTR order
        // through a provider that actually releases the number in minutes
        // (like Durian) or has no long-hold product at all (like Getatext,
        // whose own docstring says so) charges a full day's price for a
        // rental that dies almost immediately, with no refund path.
        failures.push(
          `${candidate.adapter.name}: does not support long-term rentals`,
        );
        continue;
      }

      try {
        rented = await candidate.adapter.getNumber(candidate.account.id, {
          providerServiceCode: mapping.providerServiceCode,
          areaCode: dto.areaCode,
          carrier: dto.carrier,
          countryCode: dto.countryCode,
        });
        usedAdapter = candidate.adapter;
        usedProviderAccountId = candidate.account.id;
        break;
      } catch (err) {
        failures.push(
          `${candidate.adapter.name}: ${err instanceof Error ? err.message : String(err)}`,
        );
        this.logger.warn(
          `Provider "${candidate.adapter.name}" failed to fulfil a number, trying the next one: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    if (!mappingFound) {
      throw new RentalNotFoundError(
        RentalErrorCode.NO_PROVIDER_MAPPING,
        'Service not available from any active provider',
      );
    }
    if (!rented || !usedAdapter || !usedProviderAccountId) {
      // Raw provider failure messages can embed request details (some
      // adapters build URLs containing their API key) — logged in full
      // server-side, but never returned to the end user.
      this.logger.error(
        `NO_NUMBERS_AVAILABLE for service "${dto.serviceCode}": ${failures.join('; ')}`,
      );
      throw new RentalError(
        RentalErrorCode.NO_NUMBERS_AVAILABLE,
        'NO_NUMBERS_AVAILABLE: no provider could fulfil this request right now',
      );
    }

    return { rented, usedAdapter, usedProviderAccountId };
  }

  /**
   * dto.providerAccountId path — the customer picked this exact row off the
   * price list, so this tries only that one account and never substitutes a
   * different provider on failure (that would silently charge/hand over a
   * different price than the one the customer actually saw and chose).
   */
  private async reserveNumberFromPinnedProvider(
    service: Service,
    dto: CreateRentalDto,
  ): Promise<{
    rented: RentedNumber;
    usedAdapter: ProviderAdapter;
    usedProviderAccountId: string;
  }> {
    const providerAccountId = dto.providerAccountId!;
    const [candidates, mapping] = await Promise.all([
      this.providerRouter.getAvailable(),
      this.prisma.providerServiceMap.findUnique({
        where: {
          serviceId_providerAccountId: {
            serviceId: service.id,
            providerAccountId,
          },
        },
      }),
    ]);
    const candidate = candidates.find(
      (c) => c.account.id === providerAccountId,
    );

    if (!candidate || !mapping) {
      throw new RentalError(
        RentalErrorCode.PROVIDER_NOT_AVAILABLE,
        'PROVIDER_NOT_AVAILABLE: the selected provider is no longer active or no longer carries this service',
      );
    }
    if (dto.isLtr && !candidate.adapter.supportsLongTerm) {
      // Same fail-closed reasoning as the LTR check in reserveNumber() above.
      throw new RentalError(
        RentalErrorCode.LTR_NOT_AVAILABLE,
        'LTR_NOT_AVAILABLE: the selected provider does not support long-term rentals',
      );
    }

    try {
      const rented = await candidate.adapter.getNumber(candidate.account.id, {
        providerServiceCode: mapping.providerServiceCode,
        areaCode: dto.areaCode,
        carrier: dto.carrier,
        countryCode: dto.countryCode,
      });
      return {
        rented,
        usedAdapter: candidate.adapter,
        usedProviderAccountId: candidate.account.id,
      };
    } catch (err) {
      this.logger.warn(
        `Pinned provider "${candidate.adapter.name}" failed to fulfil a number (no failover, by design): ${err instanceof Error ? err.message : String(err)}`,
      );
      throw new RentalError(
        RentalErrorCode.PROVIDER_NOT_AVAILABLE,
        'PROVIDER_NOT_AVAILABLE: the selected provider could not fulfil this request right now',
      );
    }
  }

  private async persistRentalTx(params: {
    dto: CreateRentalDto;
    service: Service;
    unitCostCents: number;
    userId: string;
    user: User;
    rented: RentedNumber;
    usedProviderAccountId: string;
    usedAdapter: ProviderAdapter;
  }) {
    const {
      dto,
      service,
      unitCostCents,
      userId,
      user,
      rented,
      usedProviderAccountId,
      usedAdapter,
    } = params;

    // LTR runs on its own daily billing cycle (LtrBillingCron), independent
    // of whatever short activation window the provider's own getNumber()
    // call returned — that field describes a short-code activation, not a
    // long-term number.
    let expiresAt: Date;
    if (dto.isLtr) {
      expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    } else if (rented.expiresInSeconds !== undefined) {
      expiresAt = new Date(Date.now() + rented.expiresInSeconds * 1_000);
    } else {
      // SiteSetting.defaultRentMinutes applies uniformly across every
      // service, in place of the per-service Service.rentMinutes column —
      // see that field's own doc comment for why.
      const settings = await this.prisma.siteSetting.upsert({
        where: { id: 'singleton' },
        update: {},
        create: { id: 'singleton' },
      });
      expiresAt = new Date(Date.now() + settings.defaultRentMinutes * 60_000);
    }

    return this.prisma.$transaction(
      async (tx) => {
        const activeCount = await tx.rental.count({
          where: { userId, status: 'WAITING' },
        });
        if (activeCount >= user.rentalLimit) {
          throw new RentalError(RentalErrorCode.TOO_MANY_ACTIVE_RENTALS);
        }

        const created = await tx.rental.create({
          data: {
            userId,
            serviceId: service.id,
            providerAccountId: usedProviderAccountId,
            providerActivationId: rented.providerActivationId,
            // Stored without a leading "+" (every adapter's own spec/tests
            // already assume this) — but at least one live provider has been
            // observed occasionally echoing its own number back WITH one,
            // which then doubled up with the frontend's own "+" prefix.
            // Strip it here, the single place every adapter's getNumber()
            // result is persisted, rather than in each adapter individually.
            phoneNumber: rented.phoneNumber.replace(/^\+/, ''),
            costCents: unitCostCents,
            areaCode: dto.areaCode,
            carrier: dto.carrier,
            isLtr: !!dto.isLtr,
            // Auto-renew starts on for a fresh LTR rental — that's the
            // point of buying a long-term number — and the user can flip
            // it off any time via PATCH /rentals/:id/auto-renew.
            autoRenew: !!dto.isLtr,
            expiresAt,
          },
          include: { service: true, smsCodes: true },
        });

        // Transactional outbox (docs/CODE_REVIEW.md L-6, extended by
        // ADR-005): written in the SAME transaction as the Rental row (and,
        // for LTR, the balance debit below) so the two are durable
        // together. Previously enqueuePolling() ran only after this
        // transaction had already committed, with no compensation if the
        // BullMQ .add() call itself failed (Redis down/slow) — an LTR
        // rental could get charged and then never polled. Now the intent
        // to poll is committed atomically with the rental; create()'s
        // fast-path enqueue below is just a low-latency optimization, and
        // OutboxDispatcherCron is the actual durability guarantee.
        const outboxEvent = await tx.outboxEvent.create({
          data: {
            routingKey: 'rental.poll.enqueue',
            payload: {
              rentalId: created.id,
              delayMs: dto.isLtr
                ? LTR_POLL_INTERVAL_MS
                : (usedAdapter.pollIntervalMs ?? POLL_INTERVAL_MS),
            },
          },
        });

        if (dto.isLtr) {
          // LTR pays upfront for day 1 instead of on code receipt — "pay
          // only on success" is a short-rental promise that doesn't make
          // sense once the number is meant to stay assigned for days
          // regardless of whether a code ever arrives on any given day.
          const debited = await tx.user.updateMany({
            where: { id: userId, balanceCents: { gte: unitCostCents } },
            data: { balanceCents: { decrement: unitCostCents } },
          });
          if (debited.count === 0) {
            // Lost a race against another concurrent charge for this same
            // user between the balance check above and here — throwing
            // aborts the whole transaction, and the catch in create()
            // releases the number back to the provider same as any other
            // failure.
            throw new RentalError(RentalErrorCode.NOT_ENOUGH_BALANCE);
          }

          const billedUser = await tx.user.findUniqueOrThrow({
            where: { id: userId },
          });
          await tx.transaction.create({
            data: {
              userId,
              type: 'RENTAL_CHARGE',
              amountCents: -unitCostCents,
              balanceAfterCents: billedUser.balanceCents,
              meta: {
                rentalId: created.id,
                service: service.name,
                ltr: true,
              },
            },
          });
          await applyReferralCommission(
            tx,
            billedUser,
            created.id,
            unitCostCents,
            this.logger,
          );
        }

        return { rental: created, outboxEventId: outboxEvent.id };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  private async enqueuePolling(
    rental: { id: string },
    dto: CreateRentalDto,
    usedAdapter: ProviderAdapter,
  ): Promise<void> {
    await this.pollingQueue.add(
      'poll',
      { rentalId: rental.id },
      {
        // Deterministic per rental (ADR-005) — a redundant add() with the
        // same jobId while the job is still in Redis (not yet completed and
        // removed) is a safe no-op rather than a second concurrent job, the
        // secondary defense behind the outbox claim in create() for the
        // fast-path/dispatcher race.
        jobId: `poll_${rental.id}`,
        delay: dto.isLtr
          ? LTR_POLL_INTERVAL_MS
          : (usedAdapter.pollIntervalMs ?? POLL_INTERVAL_MS),
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
  }

  /**
   * Unchanged contract (flat array, most-recent-50) — this backs the live
   * polling store shared by DashboardStats/ActiveRentalsTable/RecentActivity,
   * which all expect a plain array. Deep history browsing is a different
   * concern with different needs (search, paging further back than 50) —
   * see findHistoryForUser below, which is what the History page actually
   * calls.
   */
  async findAllForUser(userId: string) {
    const rentals = await this.prisma.rental.findMany({
      where: { userId },
      include: { service: true, smsCodes: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const codes = await visibleProviderCodes(this.prisma, userId);
    return rentals.map((r) => this.toDto(r, codes));
  }

  /** Real pagination for the Rentals page (docs C-09: previously no way to page further back than the fixed 50-row cap). */
  async findHistoryForUser(
    userId: string,
    {
      page = 1,
      limit = 20,
      search = '',
      status = '',
      country = '',
      type = '',
    }: ListQueryDto,
  ) {
    // Comma-separated status list — kept as a general filter capability even
    // though the Rentals page itself now splits by term (see `type` below),
    // not status.
    const ALL_STATUSES = Object.values(RentalStatus);
    const statuses = status
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s): s is RentalStatus =>
        (ALL_STATUSES as readonly string[]).includes(s),
      );

    // The Country filter is a calling-code prefix match, not a real stored
    // field — Rental has no country column, so this mirrors the same
    // best-effort phone-prefix guess the table's Country column already
    // shows (see calling-codes.ts / frontend's phoneCountry.ts).
    const countryFilter = isKnownCallingCodePrefix(country) ? country : '';

    // "long" / "short" — the Rentals page's own tab strip, backed by the
    // real isLtr flag rather than a separate invented category.
    const isLtrFilter =
      type === 'long' ? true : type === 'short' ? false : undefined;

    const where: Prisma.RentalWhereInput = {
      userId,
      // Matches the "Search phone or service" placeholder on both pages
      // that use this endpoint — search used to only match the service
      // name, silently ignoring the phone-number half of that promise.
      ...(search
        ? {
            OR: [
              { service: { name: { contains: search, mode: 'insensitive' } } },
              { phoneNumber: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(countryFilter ? { phoneNumber: { startsWith: countryFilter } } : {}),
      ...(statuses.length > 0 ? { status: { in: statuses } } : {}),
      ...(isLtrFilter !== undefined ? { isLtr: isLtrFilter } : {}),
    };

    const [rentals, total] = await Promise.all([
      this.prisma.rental.findMany({
        where,
        include: { service: true, smsCodes: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.rental.count({ where }),
    ]);

    const codes = await visibleProviderCodes(this.prisma, userId);
    return paginate(
      rentals.map((r) => this.toDto(r, codes)),
      total,
      page,
      limit,
    );
  }

  async findOne(userId: string, rentalId: string) {
    const rental = await this.prisma.rental.findFirst({
      where: { id: rentalId, userId },
      include: { service: true, smsCodes: true },
    });
    return rental ? this.toDto(rental) : null;
  }

  async cancel(userId: string, rentalId: string) {
    const rental = await this.prisma.rental.findFirst({
      where: { id: rentalId, userId },
      include: { providerAccount: true },
    });
    if (!rental) throw new NotFoundException('Rental not found');
    if (rental.status !== 'WAITING') {
      throw new BadRequestException('ACCESS_READY'); // mirrors sms-activate's "already got the code" error
    }

    // ADR-008: claim the WAITING→CANCELLED transition keyed on the exact
    // expiresAt read above, not just status — closes a second race a
    // status-only guard still missed: RentalPollingProcessor claiming
    // RECEIVED is one competing writer, but resend() is another. resend()
    // claims WAITING→WAITING (a new expiresAt, same status string) to charge
    // for another code; a status-only guard here still matches after that,
    // silently overwriting the just-paid-for resend to CANCELLED — the
    // charge stands, no new code will ever arrive (the polling processor's
    // early-return on status !== 'WAITING' stops it), and CANCELLED isn't
    // refundable through admin-payments.service.ts's refundRental() either.
    // Keying on expiresAt too means a resend() that already moved it
    // forward makes this claim fail exactly like the RECEIVED race does —
    // a lost claim isn't an error from the caller's perspective either way,
    // the rental resolved one way or another.
    //
    // Claimed BEFORE calling the provider, not after — previously the
    // provider call happened first and this claim second, so a lost claim
    // (the DB shows the rental already resolved some other way, e.g. a
    // concurrent resend()) still left the provider-side cancel/release
    // already sent. A resend() that won the race charges the user for a new
    // code that can then never arrive, because the provider was told to
    // release/reject that same number moments earlier regardless.
    const claimed = await this.prisma.rental.updateMany({
      where: { id: rental.id, status: 'WAITING', expiresAt: rental.expiresAt },
      data: { status: 'CANCELLED' },
    });
    if (claimed.count === 0) {
      return { success: true }; // already resolved another way — nothing to cancel at the provider
    }

    // Must be the provider that actually fulfilled this rental, not
    // "whatever is primary right now" — see ProviderRouterService docstring.
    const adapter = this.providerRouter.getByProviderName(
      rental.providerAccount.providerName,
    );
    await adapter.cancel(rental.providerAccountId, rental.providerActivationId);

    return { success: true };
  }

  /**
   * Manually closes out a RECEIVED rental early. Not the primary path any
   * more — RentalPollingProcessor now auto-finishes a non-LTR rental on its
   * own once its normal rental window elapses (matching how competitor
   * providers never exposed a manual "finish" action either), so nothing in
   * this app's own frontend calls this today. Left in place as a REST
   * escape hatch for anyone integrating directly against the API who wants
   * a rental off their active list before its window naturally ends.
   * Doesn't touch balance/billing — that already happened when the rental
   * reached RECEIVED.
   */
  async finish(userId: string, rentalId: string) {
    const rental = await this.prisma.rental.findFirst({
      where: { id: rentalId, userId },
    });
    if (!rental) throw new NotFoundException('Rental not found');
    if (rental.status !== 'RECEIVED') {
      throw new BadRequestException(
        'Only a rental that has received a code can be finished',
      );
    }

    await this.prisma.rental.update({
      where: { id: rental.id },
      data: { status: 'FINISHED' },
    });
    return { success: true };
  }

  /**
   * Lets a customer pay for one more code on an already-active short-term
   * rental (Service.multipleSms only) instead of buying a whole new number
   * — e.g. an app that sends a second OTP mid-flow. Priced above the
   * rental's own frozen costCents (never the service's current live price
   * — same precedent as LtrBillingCron billing off Rental.costCents, not a
   * fresh Service read) by SiteSetting.shortTermResendSurchargePercent
   * (admin-configurable, e.g. 60 = 160% of the original price), and charged
   * up front rather than on code receipt — this doesn't call the provider
   * again, it only re-opens this app's own polling window on the same
   * number, so there's no provider-cost signal to defer billing on.
   */
  async resend(userId: string, rentalId: string) {
    const rental = await this.prisma.rental.findFirst({
      where: { id: rentalId, userId },
      include: { service: true },
    });
    if (!rental) throw new NotFoundException('Rental not found');
    if (rental.isLtr) {
      throw new BadRequestException(
        'Long-term rentals renew automatically each day at the same price — this is only for short-term rentals.',
      );
    }
    if (!rental.service.multipleSms) {
      throw new BadRequestException(
        'This service does not support requesting another code.',
      );
    }
    if (
      (rental.status !== 'WAITING' && rental.status !== 'RECEIVED') ||
      rental.expiresAt.getTime() <= Date.now()
    ) {
      throw new BadRequestException(
        'This rental is no longer active — rent a new number instead.',
      );
    }

    const settings = await this.prisma.siteSetting.upsert({
      where: { id: 'singleton' },
      update: {},
      create: { id: 'singleton' },
    });
    const chargeCents = Math.round(
      (rental.costCents * (100 + settings.shortTermResendSurchargePercent)) /
        100,
    );
    // SiteSetting.defaultRentMinutes, not Service.rentMinutes — same
    // uniform-across-every-service policy as the original rental's own
    // expiresAt (persistRentalTx).
    const expiresAt = new Date(
      Date.now() + settings.defaultRentMinutes * 60_000,
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      // ADR-007: claim the WAITING/RECEIVED→WAITING transition FIRST,
      // before charging anything — two concurrent resend() calls (a
      // double-click, a flaky client retry) previously could both pass the
      // outer status/expiry read above, both debit the balance, and both
      // charge for what the user experiences as a single click, because
      // nothing claimed the rental's own state transition the way every
      // other charge site in this codebase does.
      //
      // Keyed on the EXACT expiresAt read above, not a fresh `{ gt: now }`
      // check — this is load-bearing, confirmed by a live concurrent-request
      // test that caught it: `status IN ('WAITING','RECEIVED')` alone is not
      // exclusive when the starting status is already 'WAITING', because
      // writing status: 'WAITING' back over an already-'WAITING' row is a
      // no-op the second transaction's WHERE clause still matches. The exact
      // stale-expiresAt compare-and-swap (same idiom as
      // ltr-billing.cron.ts's own claim) is what actually provides
      // exclusivity: the first transaction to commit changes expiresAt to a
      // new value, so the second transaction's WHERE (still matching the
      // now-stale value it read) matches zero rows.
      const claimed = await tx.rental.updateMany({
        where: {
          id: rental.id,
          status: { in: ['WAITING', 'RECEIVED'] },
          expiresAt: rental.expiresAt,
        },
        data: { status: 'WAITING', expiresAt },
      });
      if (claimed.count === 0) {
        throw new BadRequestException(
          'This rental is no longer active — rent a new number instead.',
        );
      }

      // Same conditional-updateMany claim idiom as the original rental
      // charge — never let this push the balance negative.
      const debited = await tx.user.updateMany({
        where: { id: userId, balanceCents: { gte: chargeCents } },
        data: { balanceCents: { decrement: chargeCents } },
      });
      if (debited.count === 0) {
        throw new BadRequestException('Not enough balance for another code.');
      }

      const user = await tx.user.findUniqueOrThrow({ where: { id: userId } });
      await tx.transaction.create({
        data: {
          userId,
          type: 'RENTAL_CHARGE',
          amountCents: -chargeCents,
          balanceAfterCents: user.balanceCents,
          rentalId: rental.id,
          meta: {
            rentalId: rental.id,
            service: rental.service.name,
            resend: true,
            surchargePercent: settings.shortTermResendSurchargePercent,
          },
        },
      });
      try {
        await applyReferralCommission(
          tx,
          user,
          rental.id,
          chargeCents,
          this.logger,
        );
      } catch (err) {
        // Must not roll back the charge that already stands — same
        // guarantee as the polling processor's own referral-commission
        // try/catch around the original rental charge.
        this.logger.error(
          `Referral commission crediting failed for resend on rental ${rental.id} — the charge still stands: ${err instanceof Error ? err.message : String(err)}`,
        );
      }

      return tx.rental.findUniqueOrThrow({
        where: { id: rental.id },
        include: { service: true, smsCodes: true },
      });
    });

    // No jobId (ADR-005 correction, see rental-polling.processor.ts's
    // "still waiting" branch for the full reasoning) — this doesn't race
    // any other writer for the same job, so a deterministic id would only
    // add the self-collision risk found live, for no benefit.
    await this.pollingQueue.add(
      'poll',
      { rentalId: rental.id },
      {
        delay: POLL_INTERVAL_MS,
        removeOnComplete: true,
        removeOnFail: true,
      },
    );

    return { ...this.toDto(updated), chargeCents };
  }

  /**
   * Toggles whether an LTR rental keeps billing itself forward. Turning it
   * off doesn't cancel the number immediately — it just lets LtrBillingCron
   * let it lapse to EXPIRED at its current expiresAt instead of charging
   * another day; turning it back on before then resumes normal renewal.
   */
  async setAutoRenew(userId: string, rentalId: string, enabled: boolean) {
    const rental = await this.prisma.rental.findFirst({
      where: { id: rentalId, userId },
    });
    if (!rental) throw new NotFoundException('Rental not found');
    if (!rental.isLtr) {
      throw new BadRequestException(
        'Auto-renew only applies to long-term rentals',
      );
    }
    if (rental.status !== 'WAITING') {
      throw new BadRequestException('This rental is no longer active');
    }

    const updated = await this.prisma.rental.update({
      where: { id: rental.id },
      data: { autoRenew: enabled },
      include: { service: true, smsCodes: true },
    });
    return this.toDto(updated);
  }

  private toDto(
    rental: Prisma.RentalGetPayload<{
      include: { service: true; smsCodes: true };
    }>,
    providerCodes: Map<string, string> | null = null,
  ) {
    return {
      id: rental.id,
      serviceName: rental.service.name,
      // Lets the frontend re-issue the same rental (a "Renew" action) via a
      // plain POST /rentals with this code — without it, renewing would need
      // a name→code lookup the frontend has no reliable way to do itself.
      serviceCode: rental.service.code,
      phoneNumber: rental.phoneNumber,
      code: rental.smsCodes.at(-1)?.code ?? null,
      // Every code received on this rental, oldest first — a short rental
      // almost always has 0 or 1 (nothing re-polls after the first code
      // arrives), but an LTR rental keeps receiving codes for as long as
      // it stays alive, so this can legitimately grow much longer for those.
      smsCodes: rental.smsCodes.map((c) => ({
        code: c.code,
        fullText: c.fullText,
        receivedAt: c.receivedAt,
      })),
      status: rental.status,
      costCents: rental.costCents,
      // Drives the frontend's "Get another code" button — only shown for a
      // short rental whose service supports it (see resend() above).
      multipleSms: rental.service.multipleSms,
      // isLtr/autoRenew: false/false for every ordinary short rental — only
      // meaningful once a rental was created with isLtr: true (see create()).
      isLtr: rental.isLtr,
      autoRenew: rental.autoRenew,
      expiresAt: rental.expiresAt,
      createdAt: rental.createdAt,
      ...(providerCodes && {
        providerCode: providerCodes.get(rental.providerAccountId) ?? null,
      }),
    };
  }
}
