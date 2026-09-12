import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminAuditService } from './admin-audit.service';
import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { UpdateBlogPostDto } from './dto/update-blog-post.dto';

@Injectable()
export class AdminBlogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
  ) {}

  async findAll({
    page = 1,
    limit = 20,
    search = '',
    status = '',
  }: ListQueryDto) {
    // Trimmed so a copy-pasted search with stray leading/trailing
    // whitespace still matches instead of silently returning nothing.
    const trimmedSearch = (search ?? '').trim();
    const baseWhere: Prisma.BlogPostWhereInput = trimmedSearch
      ? {
          OR: [
            { title: { contains: trimmedSearch, mode: 'insensitive' } },
            { slug: { contains: trimmedSearch, mode: 'insensitive' } },
          ],
        }
      : {};
    const where: Prisma.BlogPostWhereInput = {
      ...baseWhere,
      ...(status === 'published'
        ? { isPublished: true }
        : status === 'draft'
          ? { isPublished: false }
          : {}),
    };

    const [items, total, grouped] = await Promise.all([
      this.prisma.blogPost.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.blogPost.count({ where }),
      this.prisma.blogPost.groupBy({
        by: ['isPublished'],
        where: baseWhere,
        _count: { _all: true },
      }),
    ]);

    const published = grouped.find((g) => g.isPublished)?._count._all ?? 0;
    const draft = grouped.find((g) => !g.isPublished)?._count._all ?? 0;
    const statusCounts = { all: published + draft, published, draft };

    return { ...paginate(items, total, page, limit), statusCounts };
  }

  /** Lowercase, hyphen-separated, ASCII-only — matches the format the old manual-entry field used to require. */
  private slugify(title: string): string {
    const base = title
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 150);
    return base || 'post';
  }

  private async uniqueSlug(title: string): Promise<string> {
    const base = this.slugify(title);
    let slug = base;
    let suffix = 2;
    // Collision loop bounded by real matching rows, not an arbitrary cap —
    // fine at this table's size (admin-authored blog posts, not user input).
    while (
      await this.prisma.blogPost.findUnique({
        where: { slug },
        select: { id: true },
      })
    ) {
      slug = `${base}-${suffix++}`;
    }
    return slug;
  }

  /** New posts go live immediately — no draft step in the create modal (see docstring on BlogPost.isPublished). */
  async create(adminId: string, dto: CreateBlogPostDto) {
    const slug = await this.uniqueSlug(dto.title);

    const post = await this.prisma.blogPost.create({
      data: { ...dto, slug, isPublished: true, publishedAt: new Date() },
    });
    await this.audit.log(adminId, 'blog.create', post.id, { slug: post.slug });
    return post;
  }

  async update(adminId: string, id: string, dto: UpdateBlogPostDto) {
    const existing = await this.prisma.blogPost.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Post not found');

    // Stamp publishedAt only the first time a post goes live — later edits
    // (including unpublish/republish) shouldn't bump its original publish date.
    const nowPublishing =
      dto.isPublished && !existing.isPublished && !existing.publishedAt;

    const post = await this.prisma.blogPost.update({
      where: { id },
      data: { ...dto, ...(nowPublishing && { publishedAt: new Date() }) },
    });
    await this.audit.log(adminId, 'blog.update', id, { ...dto });
    return post;
  }

  async remove(adminId: string, id: string) {
    const existing = await this.prisma.blogPost.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Post not found');

    await this.prisma.blogPost.delete({ where: { id } });
    await this.audit.log(adminId, 'blog.delete', id, { slug: existing.slug });
    return { id };
  }
}
