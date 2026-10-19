import { NotFoundException } from '@nestjs/common';
import { BlogService } from './blog.service';

/**
 * Covers the live-vs-frozen author name resolution added alongside
 * BlogPost.authorId: a post whose author relation still resolves (the
 * common case) must show that account's *current* fullName, not the name
 * snapshotted at creation — that's the whole point of a user being able to
 * rename themselves on /profile and have it show up here without editing
 * old posts. A post with no live author (authorId null — a legacy pre-
 * authorId post, or a since-deleted account) must fall back to the frozen
 * authorName column instead.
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
    it('prefers the live author.fullName over the frozen authorName snapshot', async () => {
      prisma.blogPost.findUnique.mockResolvedValue(post());

      const result = await service.findBySlug('post-1');

      expect(result.authorName).toBe('Live Name');
      expect(prisma.blogPost.findUnique).toHaveBeenCalledWith({
        where: { slug: 'post-1' },
        include: { author: { select: { fullName: true } } },
      });
    });

    it('falls back to the frozen authorName when there is no live author (deleted account, or a legacy pre-authorId post)', async () => {
      prisma.blogPost.findUnique.mockResolvedValue(post({ author: null }));

      const result = await service.findBySlug('post-1');

      expect(result.authorName).toBe('Frozen Name');
    });

    it('falls back when the live account exists but has no fullName set', async () => {
      prisma.blogPost.findUnique.mockResolvedValue(
        post({ author: { fullName: null } }),
      );

      const result = await service.findBySlug('post-1');

      expect(result.authorName).toBe('Frozen Name');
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
    it('resolves the live author name per post and strips content/author from the response', async () => {
      prisma.blogPost.findMany.mockResolvedValue([
        post({ id: 'a', author: { fullName: 'Live A' } }),
        post({ id: 'b', author: null, authorName: 'Frozen B' }),
      ]);

      const result = await service.findAllPublished();

      expect(result.map((p: any) => p.authorName)).toEqual([
        'Live A',
        'Frozen B',
      ]);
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
