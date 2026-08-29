import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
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

  async findAll({ page = 1, limit = 10, search = '' }: ListQueryDto) {
    const where: Prisma.BlogPostWhereInput = search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { slug: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      this.prisma.blogPost.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.blogPost.count({ where }),
    ]);

    return paginate(items, total, page, limit);
  }

  async create(adminId: string, dto: CreateBlogPostDto) {
    const existing = await this.prisma.blogPost.findUnique({ where: { slug: dto.slug } });
    if (existing) throw new ConflictException('A post with this slug already exists');

    const post = await this.prisma.blogPost.create({
      data: { ...dto, publishedAt: dto.isPublished ? new Date() : null },
    });
    await this.audit.log(adminId, 'blog.create', post.id, { slug: post.slug });
    return post;
  }

  async update(adminId: string, id: string, dto: UpdateBlogPostDto) {
    const existing = await this.prisma.blogPost.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Post not found');

    if (dto.slug && dto.slug !== existing.slug) {
      const slugTaken = await this.prisma.blogPost.findUnique({ where: { slug: dto.slug } });
      if (slugTaken) throw new ConflictException('A post with this slug already exists');
    }

    // Stamp publishedAt only the first time a post goes live — later edits
    // (including unpublish/republish) shouldn't bump its original publish date.
    const nowPublishing = dto.isPublished && !existing.isPublished && !existing.publishedAt;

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
