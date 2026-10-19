import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CloudinaryService } from '../uploads/cloudinary.service';
import { AdminAuditService } from './admin-audit.service';
import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { ListQueryDto, paginate } from '../common/dto/list-query.dto';
import { UpdateBlogPostDto } from './dto/update-blog-post.dto';

const EXCERPT_MAX_LENGTH = 160;

@Injectable()
export class AdminBlogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AdminAuditService,
    private readonly cloudinary: CloudinaryService,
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

    const [rows, total, grouped] = await Promise.all([
      this.prisma.blogPost.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { author: { select: { fullName: true } } },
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

    // Same rule as the public blog.service.ts: only ever the author's own
    // live, current fullName — never the authorName snapshot frozen at
    // creation, and never a guessed fallback. No live, named author (no
    // authorId, a deleted account, or one that never set a fullName) means
    // no "Created by" shown at all, by explicit decision (2026-10-19).
    const items = rows.map(({ author, ...post }) => ({
      ...post,
      authorName: author?.fullName ?? null,
    }));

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

  /** Strips HTML (content is TipTap-generated markup, not plain text) and truncates on a word boundary — shown on the public blog list page in place of the old manually-typed excerpt field. */
  private deriveExcerpt(content: string): string {
    const text = content
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length <= EXCERPT_MAX_LENGTH) return text;
    const truncated = text.slice(0, EXCERPT_MAX_LENGTH);
    const lastSpace = truncated.lastIndexOf(' ');
    return `${truncated.slice(0, lastSpace > 0 ? lastSpace : EXCERPT_MAX_LENGTH)}…`;
  }

  /**
   * Author is always the acting admin, not a free-typed field — see
   * create-blog-post.dto.ts's docstring. authorName/authorRole are still
   * stored as a snapshot (the fallback for a later-deleted admin account —
   * see BlogPost.authorId's schema comment), but authorId is what
   * blog.service.ts's reads actually prefer, so a display-name change on
   * /profile shows up on this admin's posts without editing them.
   */
  private async resolveAuthor(
    adminId: string,
  ): Promise<{ authorId: string; authorName: string; authorRole: string }> {
    const admin = await this.prisma.user.findUniqueOrThrow({
      where: { id: adminId },
      select: { fullName: true, email: true, role: true },
    });
    return {
      authorId: adminId,
      authorName: admin.fullName || admin.email.split('@')[0],
      authorRole: admin.role === 'admin' ? 'Admin' : 'Staff',
    };
  }

  /** Cover image / inline content images both land here — same upload, different caller. */
  async uploadImage(file: {
    buffer: Buffer;
    mimetype: string;
    size: number;
  }): Promise<{ url: string }> {
    const MAX_BYTES = 5 * 1024 * 1024;
    if (!file.mimetype.startsWith('image/')) {
      throw new BadRequestException('IMAGE_MUST_BE_AN_IMAGE');
    }
    if (file.size > MAX_BYTES) {
      throw new BadRequestException('IMAGE_TOO_LARGE');
    }
    const url = await this.cloudinary.uploadImage(file.buffer, 'dicesms/blog');
    return { url };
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
    const [slug, author] = await Promise.all([
      this.uniqueSlug(dto.title),
      this.resolveAuthor(adminId),
    ]);

    const post = await this.prisma.blogPost.create({
      data: {
        ...dto,
        ...author,
        excerpt: this.deriveExcerpt(dto.content),
        slug,
        isPublished: true,
        publishedAt: new Date(),
      },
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
      data: {
        ...dto,
        // Only re-derive when content actually changed in this patch — an
        // isPublished-only toggle (the table's on/off switch) shouldn't
        // touch the excerpt at all.
        ...(dto.content !== undefined && {
          excerpt: this.deriveExcerpt(dto.content),
        }),
        ...(nowPublishing && { publishedAt: new Date() }),
      },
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
