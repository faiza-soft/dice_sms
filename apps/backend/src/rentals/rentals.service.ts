import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { ProviderRouterService } from '../provider/provider-router.service';
import { RENTAL_POLLING_QUEUE } from '../queue/queue.module';
import { CreateRentalDto } from './dto/create-rental.dto';

const POLL_INTERVAL_MS = 3_000;

@Injectable()
export class RentalsService {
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

    const activeCount = await this.prisma.rental.count({
      where: { userId, status: 'WAITING' },
    });
    if (activeCount >= user.rentalLimit) {
      throw new BadRequestException('TOO_MANY_ACTIVE_RENTALS');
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

    const rented = await adapter.getNumber({
      providerServiceCode: mapping.providerServiceCode,
      areaCode: dto.areaCode,
      carrier: dto.carrier,
    });

    const expiresAt =
      rented.expiresInSeconds !== undefined
        ? new Date(Date.now() + rented.expiresInSeconds * 1_000)
        : new Date(Date.now() + service.rentMinutes * 60_000);

    const rental = await this.prisma.rental.create({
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

    await this.pollingQueue.add(
      'poll',
      { rentalId: rental.id },
      { delay: adapter.pollIntervalMs ?? POLL_INTERVAL_MS, removeOnComplete: true, removeOnFail: true },
    );

    return this.toDto(rental);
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
    };
  }
}
