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
   *    re-checks the concurrent-rental limit and inserts the row (and, for
   *    LTR, charges day 1 upfront).
   *  - enqueuePolling(): schedules the first status check.
   * The outer try/catch stays here rather than moving into
   * persistRentalTx(), since releasing the reserved number back to the
   * provider on failure needs `rented`/`usedAdapter` from the reservation
   * stage regardless of which later stage actually failed.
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
      const rental = await this.persistRentalTx({
        dto,
        service,
        unitCostCents,
        userId,
        user,
        rented,
        usedProviderAccountId,
      });

      await this.enqueuePolling(rental, dto, usedAdapter);

      return this.toDto(rental);
    } catch (err) {
      // Either the limit check failed, or Postgres itself aborted the
      // transaction for a serialization conflict (two concurrent creates
      // racing the same count) — either way a real number is already
      // allocated from the provider, so release it before erroring out.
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
    const unitCostCents = dto.isLtr
      ? service.ltrDailyPriceCents!
      : service.basePriceCents;

    if (dto.maxPriceCents !== undefined && unitCostCents > dto.maxPriceCents) {
      throw new RentalError(RentalErrorCode.MAX_PRICE_EXCEEDED);
    }

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (user.balanceCents < unitCostCents) {
      throw new RentalError(RentalErrorCode.NOT_ENOUGH_BALANCE);
    }

    return { service, unitCostCents, user };
  }

  /**
   * Automatic failover: try each active ProviderAccount newest-first (see
   * ProviderRouterService.getAvailable() — there's no admin-set priority),
   * moving to the next only if the current one's own getNumber() call
   * throws (network error, out of numbers, etc.) — a provider simply not
   * carrying this service is not a failure worth logging, just skip it.
   */
  private async reserveNumber(
    service: Service,
    dto: CreateRentalDto,
  ): Promise<{
    rented: RentedNumber;
    usedAdapter: ProviderAdapter;
    usedProviderAccountId: string;
  }> {
    const candidates = await this.providerRouter.getAvailable();
    let mappingFound = false;
    let rented: RentedNumber | undefined;
    let usedAdapter: ProviderAdapter | undefined;
    let usedProviderAccountId: string | undefined;
    const failures: string[] = [];

    for (const candidate of candidates) {
      const mapping = await this.prisma.providerServiceMap.findUnique({
        where: {
          serviceId_providerAccountId: {
            serviceId: service.id,
            providerAccountId: candidate.account.id,
          },
        },
      });
      if (!mapping) continue;
      mappingFound = true;

      if (dto.isLtr && candidate.adapter.supportsLongTerm === false) {
        // This provider is mapped to the service but can't sustain a
        // long-term rental (see ProviderAdapter.supportsLongTerm) — skip it
        // without ever calling getNumber(), same as "not mapped" from this
        // request's point of view, rather than silently fulfilling an LTR
        // order from a provider that will release the number in minutes.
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

  private async persistRentalTx(params: {
    dto: CreateRentalDto;
    service: Service;
    unitCostCents: number;
    userId: string;
    user: User;
    rented: RentedNumber;
    usedProviderAccountId: string;
  }) {
    const {
      dto,
      service,
      unitCostCents,
      userId,
      user,
      rented,
      usedProviderAccountId,
    } = params;

    // LTR runs on its own daily billing cycle (LtrBillingCron), independent
    // of whatever short activation window the provider's own getNumber()
    // call returned — that field describes a short-code activation, not a
    // long-term number.
    const expiresAt = dto.isLtr
      ? new Date(Date.now() + 24 * 60 * 60 * 1000)
      : rented.expiresInSeconds !== undefined
        ? new Date(Date.now() + rented.expiresInSeconds * 1_000)
        : new Date(Date.now() + service.rentMinutes * 60_000);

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
            phoneNumber: rented.phoneNumber,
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

        return created;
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
    return rentals.map((r) => this.toDto(r));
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

    return paginate(
      rentals.map((r) => this.toDto(r)),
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

    // Must be the provider that actually fulfilled this rental, not
    // "whatever is primary right now" — see ProviderRouterService docstring.
    const adapter = this.providerRouter.getByProviderName(
      rental.providerAccount.providerName,
    );
    await adapter.cancel(rental.providerAccountId, rental.providerActivationId);

    await this.prisma.rental.update({
      where: { id: rental.id },
      data: { status: 'CANCELLED' },
    });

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
    const expiresAt = new Date(
      Date.now() + rental.service.rentMinutes * 60_000,
    );

    const updated = await this.prisma.$transaction(async (tx) => {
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

      return tx.rental.update({
        where: { id: rental.id },
        data: { status: 'WAITING', expiresAt },
        include: { service: true, smsCodes: true },
      });
    });

    await this.pollingQueue.add(
      'poll',
      { rentalId: rental.id },
      { delay: POLL_INTERVAL_MS, removeOnComplete: true, removeOnFail: true },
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
    };
  }
}
