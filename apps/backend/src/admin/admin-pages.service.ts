import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { UpdateStaticPageDto } from './dto/update-static-page.dto';

const KNOWN_SLUGS = ['about', 'terms', 'privacy-policy'] as const;
const DEFAULT_TITLES: Record<string, string> = {
  about: 'About',
  terms: 'Terms and Conditions',
  'privacy-policy': 'Privacy Policy',
};

@Injectable()
export class AdminPagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  async findAll() {
    const existing = await this.prisma.staticPage.findMany({
      where: { slug: { in: [...KNOWN_SLUGS] } },
    });
    const bySlug = new Map(existing.map((p) => [p.slug, p]));
    return KNOWN_SLUGS.map(
      (slug) =>
        bySlug.get(slug) ?? {
          id: null,
          slug,
          title: DEFAULT_TITLES[slug],
          content: '',
          updatedAt: null,
        },
    );
  }

  async update(adminId: string, slug: string, dto: UpdateStaticPageDto) {
    if (!KNOWN_SLUGS.includes(slug as (typeof KNOWN_SLUGS)[number])) {
      throw new BadRequestException('Unknown page slug');
    }
    const page = await this.prisma.staticPage.upsert({
      where: { slug },
      update: { title: dto.title, content: dto.content },
      create: { slug, title: dto.title, content: dto.content },
    });
    await this.audit.log(adminId, 'pages.update', slug, { title: dto.title });
    return page;
  }
}
