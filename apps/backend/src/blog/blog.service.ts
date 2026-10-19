import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** Real reading-time estimate (~200 wpm) from the actual post body, not a fabricated per-post number. */
function estimateReadMinutes(content: string): number {
  return Math.max(1, Math.round(content.trim().split(/\s+/).length / 200));
}

const AUTHOR_SELECT = { select: { fullName: true } };

/**
 * authorId + a live join is the source of truth when it's there (so an
 * admin renaming themselves on /profile shows up on their posts without
 * editing them) — authorName falls back to the frozen snapshot taken at
 * creation (admin-blog.service.ts's resolveAuthor()) for legacy posts with
 * no authorId, or a since-deleted author's account (authorId goes null on
 * delete — see BlogPost.authorId's schema comment).
 */
function resolveAuthorName(post: {
  authorName: string;
  author: { fullName: string | null } | null;
}): string {
  return post.author?.fullName || post.authorName;
}

@Injectable()
export class BlogService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllPublished() {
    const posts = await this.prisma.blogPost.findMany({
      where: { isPublished: true },
      orderBy: { publishedAt: 'desc' },
      // Defense-in-depth — this is a small, admin-curated table today, but
      // this public, unpaginated endpoint had no ceiling at all.
      take: 500,
      select: {
        id: true,
        slug: true,
        title: true,
        excerpt: true,
        content: true,
        coverImageUrl: true,
        category: true,
        authorName: true,
        authorRole: true,
        author: AUTHOR_SELECT,
        publishedAt: true,
      },
    });
    // content itself is dropped from the list response — the list view only
    // ever needed the derived minute count, not the full article text.
    return posts.map(({ content, author, ...post }) => ({
      ...post,
      authorName: resolveAuthorName({ authorName: post.authorName, author }),
      readMinutes: estimateReadMinutes(content),
    }));
  }

  async findBySlug(slug: string) {
    const post = await this.prisma.blogPost.findUnique({
      where: { slug },
      include: { author: AUTHOR_SELECT },
    });
    if (!post || !post.isPublished)
      throw new NotFoundException('Post not found');
    const { author, ...rest } = post;
    return {
      ...rest,
      authorName: resolveAuthorName({ authorName: post.authorName, author }),
      readMinutes: estimateReadMinutes(post.content),
    };
  }

  /** Other published posts, most recent first, excluding the current one — backs the detail page's "More Updates" strip. */
  async findOtherPublished(excludeSlug: string, take = 3) {
    const posts = await this.prisma.blogPost.findMany({
      where: { isPublished: true, slug: { not: excludeSlug } },
      orderBy: { publishedAt: 'desc' },
      take,
      select: {
        id: true,
        slug: true,
        title: true,
        excerpt: true,
        coverImageUrl: true,
        category: true,
        authorName: true,
        authorRole: true,
        author: AUTHOR_SELECT,
        publishedAt: true,
      },
    });
    return posts.map(({ author, ...post }) => ({
      ...post,
      authorName: resolveAuthorName({ authorName: post.authorName, author }),
    }));
  }
}
