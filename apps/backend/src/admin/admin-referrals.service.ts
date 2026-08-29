import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';

@Injectable()
export class AdminReferralsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll({ page = 1, limit = 10, search = '' }: ListQueryDto) {
    const where: Prisma.ReferralWhereInput = search
      ? {
          OR: [
            { referrer: { email: { contains: search, mode: 'insensitive' } } },
            { referred: { email: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.referral.findMany({
        where,
        include: {
          referrer: { select: { email: true } },
          referred: { select: { email: true } },
        },
        orderBy: { totalEarnedCents: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.referral.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }
}
