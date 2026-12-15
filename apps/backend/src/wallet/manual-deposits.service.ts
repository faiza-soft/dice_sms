import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Manual deposits are closed to new requests (Cryptomus is the only deposit
 * method) — this only lets customers see the ones they already submitted.
 * AdminManualDepositsService still reviews whatever is pending.
 */
@Injectable()
export class ManualDepositsService {
  constructor(private readonly prisma: PrismaService) {}

  listOwn(userId: string) {
    return this.prisma.manualDeposit.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
  }
}
