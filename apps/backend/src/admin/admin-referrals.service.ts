import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';

@Injectable()
export class AdminReferralsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll({ page = 1, limit = 20, search = '' }: ListQueryDto) {
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    const where: Prisma.ReferralWhereInput = trimmedSearch
      ? {
          OR: [
            {
              referrer: {
                email: { contains: trimmedSearch, mode: 'insensitive' },
              },
            },
            {
              referred: {
                email: { contains: trimmedSearch, mode: 'insensitive' },
              },
            },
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
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.referral.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }
}
