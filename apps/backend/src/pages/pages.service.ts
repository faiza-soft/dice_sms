import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const KNOWN_SLUGS = new Set(['about', 'terms', 'privacy-policy']);

@Injectable()
export class PagesService {
  constructor(private readonly prisma: PrismaService) {}

  async findBySlug(slug: string) {
    if (!KNOWN_SLUGS.has(slug)) throw new NotFoundException('Page not found');
    const page = await this.prisma.staticPage.findUnique({ where: { slug } });
    return page ?? { slug, title: '', content: '' };
  }
}
