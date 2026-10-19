import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** Real reading-time estimate (~200 wpm) from the actual post body, not a fabricated per-post number. */
function estimateReadMinutes(content: string): number {
  return Math.max(1, Math.round(content.trim().split(/\s+/).length / 200));
}

const AUTHOR_SELECT = { select: { fullName: true } };

/**
 * Only ever the author's own live, current fullName — never a fallback (not
 * the authorName/authorRole snapshot frozen at creation, not an email-prefix
 * guess). A post with no linked author, or whose author never set a
 * fullName, returns null here on purpose: the frontend shows no byline at
 * all rather than a name nobody actually chose, per the explicit decision
 * that "Created by" shows a real admin's real name or nothing (2026-10-19).
 */
function resolveAuthorName(post: {
  author: { fullName: string | null } | null;
}): string | null {
  return post.author?.fullName ?? null;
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
      authorName: resolveAuthorName({ author }),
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
      authorName: resolveAuthorName({ author }),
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
      authorName: resolveAuthorName({ author }),
    }));
  }
}
