import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProviderRouterService } from '../provider/provider-router.service';
import { RENTAL_POLLING_QUEUE } from '../queue/queue.module';
import { CreateRentalDto } from './dto/create-rental.dto';

const POLL_INTERVAL_MS = 3_000;

@Injectable()
export class RentalsService {
  private readonly logger = new Logger(RentalsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providerRouter: ProviderRouterService,
    @InjectQueue(RENTAL_POLLING_QUEUE) private readonly pollingQueue: Queue,
  ) {}

  async create(userId: string, dto: CreateRentalDto) {
    const service = await this.prisma.service.findUnique({ where: { code: dto.serviceCode } });
    if (!service || !service.isActive) {
      throw new NotFoundException('Unknown or inactive service');
    }

    if (dto.maxPriceCents !== undefined && service.basePriceCents > dto.maxPriceCents) {
      throw new BadRequestException('MAX_PRICE_EXCEEDED');
    }

    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.balanceCents < service.basePriceCents) {
      throw new BadRequestException('NOT_ENOUGH_BALANCE');
    }

    const adapter = this.providerRouter.getPrimary();
    const providerAccount = await this.prisma.providerAccount.findUniqueOrThrow({
      where: { providerName: adapter.name },
    });

    const mapping = await this.prisma.providerServiceMap.findUnique({
      where: {
        serviceId_providerAccountId: {
          serviceId: service.id,
          providerAccountId: providerAccount.id,
        },
      },
    });
    if (!mapping) {
      throw new NotFoundException('Service not available from the active provider');
    }

    // The concurrent-rental-limit check below has to run in the same
    // transaction as the insert to actually close the race (two requests
    // reading the same stale count and both passing) — and that means it
    // must happen AFTER the provider call, since getNumber() is a network
    // round-trip that has no business running inside a Serializable
    // transaction. So: reserve the number first, then validate+insert
    // atomically, and release the number back to the provider if the
    // reservation loses.
    const rented = await adapter.getNumber({
      providerServiceCode: mapping.providerServiceCode,
      areaCode: dto.areaCode,
      carrier: dto.carrier,
    });

    const expiresAt =
      rented.expiresInSeconds !== undefined
        ? new Date(Date.now() + rented.expiresInSeconds * 1_000)
        : new Date(Date.now() + service.rentMinutes * 60_000);

    try {
      const rental = await this.prisma.$transaction(
        async (tx) => {
          const activeCount = await tx.rental.count({ where: { userId, status: 'WAITING' } });
          if (activeCount >= user.rentalLimit) {
            throw new BadRequestException('TOO_MANY_ACTIVE_RENTALS');
          }
          return tx.rental.create({
            data: {
              userId,
              serviceId: service.id,
              providerAccountId: providerAccount.id,
              providerActivationId: rented.providerActivationId,
              phoneNumber: rented.phoneNumber,
              costCents: service.basePriceCents,
              areaCode: dto.areaCode,
              carrier: dto.carrier,
              expiresAt,
            },
            include: { service: true, smsCodes: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );

      await this.pollingQueue.add(
        'poll',
        { rentalId: rental.id },
        { delay: adapter.pollIntervalMs ?? POLL_INTERVAL_MS, removeOnComplete: true, removeOnFail: true },
      );

      return this.toDto(rental);
    } catch (err) {
      // Either the limit check failed, or Postgres itself aborted the
      // transaction for a serialization conflict (two concurrent creates
      // racing the same count) — either way a real number is already
      // allocated from the provider, so release it before erroring out.
      await adapter.cancel(rented.providerActivationId).catch((cancelErr) => {
        this.logger.warn(
          `Failed to release provider number ${rented.providerActivationId} after a failed rental create: ${cancelErr}`,
        );
      });

      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2034') {
        throw new BadRequestException('TOO_MANY_ACTIVE_RENTALS');
      }
      throw err;
    }
  }

  async findAllForUser(userId: string) {
    const rentals = await this.prisma.rental.findMany({
      where: { userId },
      include: { service: true, smsCodes: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return rentals.map((r) => this.toDto(r));
  }

  async findOne(userId: string, rentalId: string) {
    const rental = await this.prisma.rental.findFirst({
      where: { id: rentalId, userId },
      include: { service: true, smsCodes: true },
    });
    return rental ? this.toDto(rental) : null;
  }

  async cancel(userId: string, rentalId: string) {
    const rental = await this.prisma.rental.findFirst({ where: { id: rentalId, userId } });
    if (!rental) throw new NotFoundException('Rental not found');
    if (rental.status !== 'WAITING') {
      throw new BadRequestException('ACCESS_READY'); // mirrors sms-activate's "already got the code" error
    }

    const adapter = this.providerRouter.getPrimary();
    await adapter.cancel(rental.providerActivationId);

    await this.prisma.rental.update({
      where: { id: rental.id },
      data: { status: 'CANCELLED' },
    });

    return { success: true };
  }

  private toDto(rental: {
    id: string;
    phoneNumber: string;
    costCents: number;
    status: string;
    expiresAt: Date;
    createdAt: Date;
    service: { name: string };
    smsCodes: { code: string }[];
  }) {
    return {
      id: rental.id,
      serviceName: rental.service.name,
      phoneNumber: rental.phoneNumber,
      code: rental.smsCodes.at(-1)?.code ?? null,
      status: rental.status,
      costCents: rental.costCents,
      expiresAt: rental.expiresAt,
      createdAt: rental.createdAt,
    };
  }
}
