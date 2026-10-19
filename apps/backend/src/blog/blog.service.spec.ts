import { NotFoundException } from '@nestjs/common';
import { BlogService } from './blog.service';

/**
 * Covers the live-only author name resolution added alongside
 * BlogPost.authorId: a post whose author relation resolves to a real
 * fullName shows that account's *current* name — the whole point of an
 * admin renaming themselves on /admin/settings and having it show up here
 * without editing old posts. A post with no live, named author (no
 * authorId, a since-deleted account, or an account that never set a
 * fullName) resolves to null — by explicit decision (2026-10-19) there is
 * no fallback to the authorName/authorRole snapshot frozen at creation, or
 * to any other guessed name; the frontend shows no byline at all instead.
 */
describe('BlogService', () => {
  let prisma: any;
  let service: BlogService;

  function post(overrides: Record<string, unknown> = {}) {
    return {
      id: 'post-1',
      slug: 'post-1',
      title: 'Title',
      excerpt: 'Excerpt',
      content: 'word '.repeat(50),
      coverImageUrl: null,
      category: 'Announcement',
      authorName: 'Frozen Name',
      authorRole: 'Admin',
      author: { fullName: 'Live Name' },
      publishedAt: new Date('2026-01-01'),
      isPublished: true,
      ...overrides,
    };
  }

  beforeEach(() => {
    prisma = {
      blogPost: { findMany: jest.fn(), findUnique: jest.fn() },
    };
    service = new BlogService(prisma);
  });

  describe('findBySlug', () => {
    it("uses the live author's current fullName, not the frozen authorName snapshot", async () => {
      prisma.blogPost.findUnique.mockResolvedValue(post());

      const result = await service.findBySlug('post-1');

      expect(result.authorName).toBe('Live Name');
      expect(prisma.blogPost.findUnique).toHaveBeenCalledWith({
        where: { slug: 'post-1' },
        include: { author: { select: { fullName: true } } },
      });
    });

    it('resolves to null (no fallback) when there is no linked author — deleted account, or a legacy pre-authorId post', async () => {
      prisma.blogPost.findUnique.mockResolvedValue(post({ author: null }));

      const result = await service.findBySlug('post-1');

      expect(result.authorName).toBeNull();
    });

    it('resolves to null (no fallback) when the linked account exists but never set a fullName', async () => {
      prisma.blogPost.findUnique.mockResolvedValue(
        post({ author: { fullName: null } }),
      );

      const result = await service.findBySlug('post-1');

      expect(result.authorName).toBeNull();
    });

    it('does not leak the raw author relation object into the response', async () => {
      prisma.blogPost.findUnique.mockResolvedValue(post());

      const result = await service.findBySlug('post-1');

      expect(result).not.toHaveProperty('author');
    });

    it('throws NotFoundException for an unpublished or missing post', async () => {
      prisma.blogPost.findUnique.mockResolvedValue(null);
      await expect(service.findBySlug('missing')).rejects.toBeInstanceOf(
        NotFoundException,
      );

      prisma.blogPost.findUnique.mockResolvedValue(
        post({ isPublished: false }),
      );
      await expect(service.findBySlug('post-1')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });

  describe('findAllPublished', () => {
    it('resolves the live author name per post (or null, never the frozen snapshot) and strips content/author from the response', async () => {
      prisma.blogPost.findMany.mockResolvedValue([
        post({ id: 'a', author: { fullName: 'Live A' } }),
        post({ id: 'b', author: null, authorName: 'Frozen B' }),
      ]);

      const result = await service.findAllPublished();

      expect(result.map((p: any) => p.authorName)).toEqual(['Live A', null]);
      expect(result[0]).not.toHaveProperty('content');
      expect(result[0]).not.toHaveProperty('author');
    });
  });

  describe('findOtherPublished', () => {
    it('resolves the live author name per post', async () => {
      prisma.blogPost.findMany.mockResolvedValue([
        post({ id: 'c', author: { fullName: 'Live C' } }),
      ]);

      const result = await service.findOtherPublished('current-slug');

      expect(result[0].authorName).toBe('Live C');
      expect(result[0]).not.toHaveProperty('author');
    });
  });
});
