import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { CreateFaqItemDto } from './dto/create-faq-item.dto';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { UpdateFaqItemDto } from './dto/update-faq-item.dto';

@Injectable()
export class AdminFaqService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  async findAll({ page = 1, limit = 10, search = '' }: ListQueryDto) {
    const where: Prisma.FaqItemWhereInput = search
      ? {
          OR: [
            { category: { contains: search, mode: 'insensitive' } },
            { question: { contains: search, mode: 'insensitive' } },
            { answer: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.faqItem.findMany({
        where,
        orderBy: [{ category: 'asc' }, { sortOrder: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.faqItem.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }

  async create(adminId: string, dto: CreateFaqItemDto) {
    const item = await this.prisma.faqItem.create({ data: dto });
    await this.audit.log(adminId, 'faq.create', item.id, { question: item.question });
    return item;
  }

  async update(adminId: string, id: string, dto: UpdateFaqItemDto) {
    const existing = await this.prisma.faqItem.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('FAQ item not found');

    const item = await this.prisma.faqItem.update({ where: { id }, data: dto });
    await this.audit.log(adminId, 'faq.update', id, { ...dto });
    return item;
  }

  async remove(adminId: string, id: string) {
    const existing = await this.prisma.faqItem.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('FAQ item not found');

    await this.prisma.faqItem.delete({ where: { id } });
    await this.audit.log(adminId, 'faq.delete', id, { question: existing.question });
    return { id };
  }
}
