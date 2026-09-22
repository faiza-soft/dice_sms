import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { ReplyContactMessageDto } from './dto/reply-contact-message.dto';

@Injectable()
export class AdminContactService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly audit: AdminAuditService,
  ) {}

  async findAll({
    page = 1,
    limit = 20,
    search = '',
    status = '',
  }: ListQueryDto) {
    const trimmedSearch = (search ?? '').trim();
    const baseWhere: Prisma.ContactMessageWhereInput = trimmedSearch
      ? {
          OR: [
            { email: { contains: trimmedSearch, mode: 'insensitive' } },
            { message: { contains: trimmedSearch, mode: 'insensitive' } },
          ],
        }
      : {};
    // "Replied" == repliedAt is set — there's no separate status column to
    // drift out of sync with whether a reply was actually sent (see the
    // ContactMessage model comment).
    const where: Prisma.ContactMessageWhereInput = {
      ...baseWhere,
      ...(status === 'replied'
        ? { repliedAt: { not: null } }
        : status === 'new'
          ? { repliedAt: null }
          : {}),
    };

    const [items, total, newCount, repliedCount] = await Promise.all([
      this.prisma.contactMessage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.contactMessage.count({ where }),
      this.prisma.contactMessage.count({
        where: { ...baseWhere, repliedAt: null },
      }),
      this.prisma.contactMessage.count({
        where: { ...baseWhere, repliedAt: { not: null } },
      }),
    ]);

    const statusCounts = {
      all: newCount + repliedCount,
      new: newCount,
      replied: repliedCount,
    };

    return { ...paginate(items, total, page, limit), statusCounts };
  }

  async reply(adminId: string, id: string, dto: ReplyContactMessageDto) {
    const existing = await this.prisma.contactMessage.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Message not found');

    // Send first — a delivery failure (bad mail config, provider down)
    // should surface as a real error, not a reply that's recorded as sent
    // but never actually reached the visitor.
    await this.mail.sendMail(
      existing.email,
      'Re: Your message to DiceSMS support',
      `${dto.reply}\n\n---\nYour original message:\n${existing.message}`,
    );

    const updated = await this.prisma.contactMessage.update({
      where: { id },
      data: {
        adminReply: dto.reply,
        repliedAt: new Date(),
        repliedByAdminId: adminId,
      },
    });
    await this.audit.log(adminId, 'contact.reply', id, {
      email: existing.email,
    });
    return updated;
  }
}
