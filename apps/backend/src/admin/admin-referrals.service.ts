import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class AdminReferralsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.referral.findMany({
      include: {
        referrer: { select: { email: true } },
        referred: { select: { email: true } },
      },
      orderBy: { totalEarnedCents: 'desc' },
    });
  }
}
